import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";
import React from "react";
import ts from "typescript";
import * as cmpModule from "../src/lib/google-cmp";
import * as consentModule from "../src/lib/consent";
import * as contactSubjects from "../src/app/pt/contato/contact-subjects";
import { nutritionistConfig } from "../src/config/nutritionist";
import type { ContactFormState } from "../src/app/pt/contato/actions";
import * as jsxRuntime from "react/jsx-runtime";
import { renderToStaticMarkup } from "react-dom/server";
import { buildConsent, readConsent, saveConsent, CONSENT_STORAGE_KEY, CONSENT_COOKIE_NAME, CONSENT_MAX_AGE, CONSENT_CHANGED, OPEN_CONSENT, openConsentPreferences, syncGoogleConsentMode } from "../src/lib/consent";
import { applyConsentServices, leavePublicPage, isPublicPath, trackAnalyticsEvent } from "../src/lib/consent-services";
import { CONSENT_DEFAULT_SCRIPT } from "../src/components/analytics/ConsentModeInit";
import { CookieConsentPanel } from "../src/components/consent/CookieConsent";
import { ADSENSE_CLIENT, ADSENSE_PUBLISHER } from "../src/config/monetization";

type FakeScript = { id: string; src: string; async: boolean };
function browser() {
  const storage = new Map<string, string>(); const cookies = new Map<string, string>();
  const scripts: FakeScript[] = []; const events = new EventTarget(); const calls: unknown[][] = [];
  let reloads = 0;
  const win = Object.assign(events, { __nemCmp: { api: false, uiShown: false } as Record<string, unknown>, localStorage: { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => storage.set(k, v), removeItem: (k: string) => storage.delete(k) }, location: { protocol: "https:", hostname: "www.example.com", pathname: "/pt", href: "https://www.example.com/pt", reload: () => { reloads++; } }, gtag: (...args: unknown[]) => calls.push(args) });
  const doc = { get cookie() { return [...cookies].map(([k,v]) => k + "=" + v).join("; "); }, set cookie(value: string) { const pair = value.split(";")[0]; const index = pair.indexOf("="); const key = pair.slice(0,index); if(value.includes("Max-Age=0")) cookies.delete(key); else cookies.set(key, pair.slice(index+1)); }, head: { appendChild: (s: FakeScript) => scripts.push(s) }, createElement: () => ({ id: "", src: "", async: false }), querySelector: () => null, getElementById: (id: string) => scripts.find(s=>s.id===id) ?? null };
  Object.defineProperty(globalThis, "window", { value: win, configurable: true }); Object.defineProperty(globalThis, "document", { value: doc, configurable: true });
  readConsent(true);
  return { storage, cookies, scripts, calls, win, get reloads() { return reloads; } };
}

test("defaults deny four signals without fetching any resource", () => {
  const context = { window: {} }; vm.runInNewContext(CONSENT_DEFAULT_SCRIPT, context);
  const queue = (context.window as { dataLayer: IArguments[] }).dataLayer;
  assert.equal(queue[0][0], "consent"); assert.equal(queue[0][1], "default");
  assert.deepEqual(JSON.parse(JSON.stringify(queue[0][2])), { ad_storage:"denied", ad_user_data:"denied", ad_personalization:"denied", analytics_storage:"denied" });
});
test("the server-rendered notice is revealed early for unresolved visitors only", () => {
  const versionMismatch = JSON.stringify({ ...buildConsent(true), version: 2 });
  const expired = JSON.stringify({ ...buildConsent(false), updatedAt: "2000-01-01T00:00:00Z" });
  const accepted = JSON.stringify(buildConsent(true));
  const rejected = JSON.stringify(buildConsent(false));
  const rule = consentModule.CONSENT_NOTICE_HIDDEN_RULE;
  for (const [stored, cookie, hidden] of [
    [null, "", false], [versionMismatch, "", false], [expired, "", false],
    [accepted, "", true], [rejected, "", true], ["{", "", false],
    [null, `${CONSENT_COOKIE_NAME}=${encodeURIComponent(rejected)}`, true],
  ] as const) {
    const rules = [rule];
    const window = new EventTarget();
    Object.assign(window, { localStorage: { getItem: (key: string) => key === CONSENT_STORAGE_KEY ? stored : null } });
    const sheet = {
      cssRules: rules,
      deleteRule: (index: number) => rules.splice(index, 1),
    };
    const document = { cookie, getElementById: () => ({ sheet }) };
    vm.runInNewContext(consentModule.consentNoticeBootstrapScript(), { window, document });
    assert.equal(Boolean(rules.length), hidden);
  }
});
test("the provisional notice steps aside for the Google CMP until React takes over", () => {
  const rule = consentModule.CONSENT_NOTICE_HIDDEN_RULE;
  const rules = [rule];
  const window = Object.assign(new EventTarget(), { __nemCmp: { uiShown: true }, localStorage: { getItem: () => null } });
  const sheet = {
    cssRules: rules,
    insertRule: (value: string, index: number) => rules.splice(index, 0, value),
    deleteRule: (index: number) => rules.splice(index, 1),
  };
  const document = { cookie: "", getElementById: () => ({ sheet }) };
  vm.runInNewContext(consentModule.consentNoticeBootstrapScript(), { window, document });
  assert.deepEqual(rules, [rule]);
  window.__nemCmp.uiShown = false;
  window.dispatchEvent(new Event(cmpModule.CMP_CHANGED));
  assert.deepEqual(rules, []);
  window.__nemCmp.uiShown = true;
  window.dispatchEvent(new Event(cmpModule.CMP_CHANGED));
  assert.deepEqual(rules, [rule]);
  window.dispatchEvent(new Event(consentModule.CONSENT_NOTICE_READY));
  window.__nemCmp.uiShown = false;
  window.dispatchEvent(new Event(cmpModule.CMP_CHANGED));
  assert.deepEqual(rules, [rule]);
});
test("new visitor: no optional script; no decision is persisted automatically", () => {
  const b=browser(); assert.equal(readConsent(), null); applyConsentServices(null, "G-TEST123"); assert.equal(b.scripts.length,0); assert.equal(b.storage.size,0);
});
test("accept: persists statistics, updates only analytics, loads GA once after update", () => {
  const b=browser(); saveConsent(buildConsent(true)); applyConsentServices(readConsent(), "G-TEST123"); applyConsentServices(readConsent(), "G-TEST123");
  assert.equal(readConsent()?.analytics,true); assert.equal(readConsent()?.ads,false); assert.equal(b.scripts.length,1); assert.equal(b.scripts[0].async,true); assert.match(b.scripts[0].src,/gtag/);
  const update=b.calls.findIndex(c=>c[0]==="consent"&&c[1]==="update"); const config=b.calls.findIndex(c=>c[0]==="config"); assert.ok(update>=0&&update<config);
  assert.deepEqual(b.calls[update][2], { analytics_storage: "granted" });
});
test("reject: persisted denial survives a fresh storage read, no GA or AdSense", () => {
  const b=browser(); saveConsent(buildConsent(false)); assert.equal(readConsent(true)?.analytics,false); applyConsentServices(readConsent(), "G-TEST123"); assert.equal(b.scripts.length,0); assert.equal(b.reloads,0);
});
test("change accept to reject: replaces record, denies, cleans optional cookies and reloads", () => {
  const b=browser(); b.cookies.set("_ga","old"); b.cookies.set("session","keep"); saveConsent(buildConsent(true)); applyConsentServices(readConsent(),"G-TEST123"); saveConsent(buildConsent(false)); applyConsentServices(readConsent(),"G-TEST123");
  assert.equal(JSON.parse(b.storage.get(CONSENT_STORAGE_KEY)!).analytics,false); assert.equal(b.reloads,1); assert.equal(b.cookies.has("_ga"),false); assert.equal(b.cookies.get("session"),"keep"); assert.ok(b.cookies.has(CONSENT_COOKIE_NAME));
  assert.equal(Reflect.get(b.win,"ga-disable-G-TEST123"),true);
});
test("reload after acceptance restores decision before configuring GA", () => {
  const b=browser(); saveConsent(buildConsent(true)); const saved=b.storage.get(CONSENT_STORAGE_KEY)!; const next=browser(); next.storage.set(CONSENT_STORAGE_KEY,saved); applyConsentServices(readConsent(true),"G-TEST123"); assert.equal(next.scripts.length,1); assert.equal(next.reloads,0);
});
test("old, malformed, expired and forged consent cannot activate services", () => {
  for(const value of ["bad",JSON.stringify({...buildConsent(true),version:1}),JSON.stringify({...buildConsent(true),analytics:"true"}),JSON.stringify({...buildConsent(true),updatedAt:new Date(Date.now()-CONSENT_MAX_AGE*1000-100).toISOString()})]) {
    const b=browser(); b.storage.set(CONSENT_STORAGE_KEY,value); assert.equal(readConsent(true),null); applyConsentServices(readConsent(),"G-TEST123"); assert.equal(b.scripts.length,0);
  }
});
test("blocked localStorage falls back to the consent cookie", () => {
  const b=browser(); b.win.localStorage.setItem=()=>{throw Error("blocked");}; b.win.localStorage.getItem=()=>{throw Error("blocked");}; saveConsent(buildConsent(true)); assert.equal(readConsent(true)?.analytics,true); assert.equal(b.scripts.length,0);
});
test("storage deletion invalidates the in-memory decision", () => {
  const b=browser(); saveConsent(buildConsent(true)); b.storage.clear(); b.cookies.clear(); assert.equal(readConsent(true),null);
});
test("reopen signal and change event are observable without granting consent", () => {
  const b=browser(); let opened=0,changed=0; b.win.addEventListener(OPEN_CONSENT,()=>opened++); b.win.addEventListener(CONSENT_CHANGED,()=>changed++); openConsentPreferences(); assert.equal(opened,1); assert.equal(readConsent(),null); saveConsent(buildConsent(false)); assert.equal(changed,1);
});
test("public/private boundary: no loaded service means no reload; leaving with GA requires fresh document", () => {
  browser(); leavePublicPage(); const b=browser(); saveConsent(buildConsent(true)); applyConsentServices(readConsent(),"G-TEST123"); leavePublicPage(); assert.equal(b.reloads,1); assert.equal(isPublicPath("/login"),false); assert.equal(isPublicPath("/administracao/artigos"),false); assert.equal(isPublicPath("/pt/artigos"),true);
});
test("no GA identifier: acceptance creates no request and never writes ad signals", () => {
  const b=browser(); syncGoogleConsentMode({...buildConsent(true),ads:true}); applyConsentServices(buildConsent(true),undefined); assert.equal(b.scripts.length,0); assert.deepEqual(b.calls[0][2], { analytics_storage: "granted" });
});

test("contact events require configured GA and active statistics consent and send only to GA", () => {
  const b = browser();
  const gaId = "G-TEST123";
  const events = () => b.calls.filter(([command]) => command === "event");

  trackAnalyticsEvent("click_whatsapp");
  saveConsent(buildConsent(true));
  trackAnalyticsEvent("click_agendamento");
  assert.deepEqual(events(), []);

  applyConsentServices(readConsent(), gaId);
  trackAnalyticsEvent("click_whatsapp");
  trackAnalyticsEvent("click_agendamento");
  trackAnalyticsEvent("generate_lead");
  assert.deepEqual(events(), [
    ["event", "click_whatsapp", { send_to: gaId }],
    ["event", "click_agendamento", { send_to: gaId }],
    ["event", "generate_lead", { send_to: gaId }],
  ]);

  b.win.location.pathname = "/login";
  trackAnalyticsEvent("generate_lead");
  b.win.location.pathname = "/pt/contato";
  b.win.__nemCmp = { api: true, gdprApplies: true, uiShown: true };
  trackAnalyticsEvent("click_whatsapp");
  b.win.__nemCmp = { api: false, uiShown: false };
  saveConsent(buildConsent(false));
  trackAnalyticsEvent("click_agendamento");
  assert.equal(events().length, 3);
  assert.equal(b.scripts.length, 1);
});

test("only a persisted contact returns the marker for generate_lead", async (t) => {
  type ContactAction = typeof import("../src/app/pt/contato/actions").sendContactMessageAction;
  const testModule = { exports: {} as { sendContactMessageAction: ContactAction } };
  let databaseFails = false;
  const create = t.mock.fn(async () => {
    if (databaseFails) throw new Error("database unavailable");
  });
  const dependencies = new Map<string, unknown>([
    ["next/headers", { headers: async () => new Headers() }],
    ["@/lib/prisma", { prisma: { contactMessage: { create } } }],
    ["@/lib/rate-limit", { rateLimit: () => ({ allowed: true }) }],
    ["./contact-subjects", contactSubjects],
  ]);
  const source = fs.readFileSync("src/app/pt/contato/actions.ts", "utf8");
  const output = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText;
  vm.runInNewContext(output, {
    exports: testModule.exports,
    require(id: string) {
      assert.ok(dependencies.has(id), id);
      return dependencies.get(id);
    },
  });

  const send = (overrides: Record<string, string> = {}) => {
    const values = {
      name: "Contato de teste",
      email: "contato@example.invalid",
      subject: contactSubjects.CONTACT_SUBJECTS[0],
      message: "Mensagem para verificar o registro do formulário.",
      renderedAt: String(Date.now() - 5000),
      ...overrides,
    };
    const formData = new FormData();
    for (const [key, value] of Object.entries(values)) formData.set(key, value);
    return testModule.exports.sendContactMessageAction({ status: "idle" }, formData);
  };

  const spamCases: Record<string, string>[] = [
    { company: "bot" },
    { renderedAt: String(Date.now()) },
    { message: "https://a.invalid https://b.invalid https://c.invalid https://d.invalid https://e.invalid" },
  ];
  for (const formData of spamCases) {
    const result = await send(formData);
    assert.equal(result.status, "success");
    assert.equal("recorded" in result, false);
  }
  assert.equal(create.mock.callCount(), 0);

  const saved = await send();
  assert.equal(saved.status === "success" && saved.recorded === true, true);
  assert.equal(create.mock.callCount(), 1);

  databaseFails = true;
  const failed = await send();
  assert.equal(failed.status, "error");
  assert.equal("recorded" in failed, false);
});

test("contact reports each recorded response once, including consecutive successes", () => {
  const events: string[] = [];
  const refs: { current: unknown }[] = [];
  const effects: (() => void)[] = [];
  const testModule = { exports: {} as { ContactExperience: () => React.ReactNode } };
  let state: ContactFormState;
  let refIndex = 0;
  const mocks = new Map<string, unknown>([
    ["next/link", { default: "a", __esModule: true }],
    ["react/jsx-runtime", jsxRuntime],
    ["react-dom", {}],
    ["react", {
      useActionState: () => [state, () => {}],
      useEffect: (effect: () => void) => effects.push(effect),
      useId: () => "test-field",
      useRef: (initial: unknown) => (refs[refIndex++] ??= { current: initial }),
      useState: (initial: unknown) => [initial, () => {}],
    }],
    ["@/components/ui/SectionLabel", { SectionLabel: "span" }],
    ["@/config/nutritionist", { nutritionistConfig }],
    ["@/lib/consent-services", { trackAnalyticsEvent: (event: string) => events.push(event) }],
    ["./contact-subjects", contactSubjects],
    ["./actions", {}],
  ]);
  const source = fs.readFileSync("src/app/pt/contato/ContactExperience.tsx", "utf8");
  const output = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  vm.runInNewContext(output, {
    exports: testModule.exports,
    require(id: string) {
      assert.ok(mocks.has(id), id);
      return mocks.get(id);
    },
  });

  function render(nextState: ContactFormState) {
    state = nextState;
    refIndex = 0;
    testModule.exports.ContactExperience();
    for (const effect of effects.splice(0)) {
      effect();
      effect(); // Effects can replay without a new action response.
    }
  }

  render({ status: "success" });
  assert.deepEqual(events, []);

  const first = { status: "success", recorded: true } as const;
  render(first);
  render(first);
  assert.deepEqual(events, ["generate_lead"]);

  render({ ...first });
  assert.deepEqual(events, ["generate_lead", "generate_lead"]);
});
test("panel first layer gives equal access to accept, reject and preferences; buttons call their actual handlers", () => {
  const choices:boolean[]=[];let preferences=0;
  const tree=CookieConsentPanel({preferences:false,analytics:false,onAnalytics:()=>{},onPreferences:()=>preferences++,onSave:v=>choices.push(v)});
  const html=renderToStaticMarkup(tree); assert.match(html,/Recusar estatísticas/); assert.match(html,/Aceitar estatísticas/); assert.match(html,/>Gerenciar preferências</); assert.match(html,/não autoriza publicidade/); assert.match(html,/role="dialog"/);
  const buttons:React.ReactElement<{onClick:()=>void;children:React.ReactNode}>[]=[];
  function walk(node:React.ReactNode):void { if(!React.isValidElement<{children?:React.ReactNode}>(node)) return; if(node.type==="button") buttons.push(node as typeof buttons[number]); React.Children.forEach(node.props.children,walk); }
  walk(tree); buttons.forEach(button=>button.props.onClick()); assert.deepEqual(choices,[false,true]); assert.equal(preferences,1);
});
test("preferences show statistics and explain separate advertising controls", () => {
  let saved:boolean|undefined; const tree=CookieConsentPanel({preferences:true,analytics:true,onAnalytics:()=>{},onPreferences:()=>{},onSave:v=>{saved=v;}}); const html=renderToStaticMarkup(tree); assert.match(html,/Salvar preferências/); assert.match(html,/Este painel altera apenas Estatísticas/); assert.equal((html.match(/disabled=""/g)||[]).length,1);
  function walk(node:React.ReactNode):void { if(!React.isValidElement<{children?:React.ReactNode;onClick?:()=>void}>(node))return; if(node.type==="button"&&node.props.children==="Salvar preferências")node.props.onClick?.(); React.Children.forEach(node.props.children,walk); } walk(tree); assert.equal(saved,true);
});
test("static ads.txt and verification metadata use the confirmed publisher", () => {
  assert.equal(ADSENSE_CLIENT,"ca-pub-3638053236344020"); assert.equal(fs.readFileSync("public/ads.txt","utf8"),"google.com, "+ADSENSE_PUBLISHER+", DIRECT, f08c47fec0942fa0\n");
});

// Hook harness: exercises the actual controller effects and state, without a browser or external network.
test("controller: new user, rejection, reopen, category change, accept and reload", () => {
  browser();
  const values: unknown[]=[]; const dependencies: (unknown[]|undefined)[]=[]; const cleanups:(void|(()=>void))[]=[];
  let index=0,dirty=true;let pending:(()=>void)[]=[];
  const ReactHooks={...React,useState:(initial:unknown)=>{const i=index++; if(!(i in values))values[i]=initial;return [values[i],(value:unknown)=>{values[i]=value;dirty=true;}];},useRef:(initial:unknown)=>{const i=index++;if(!(i in values))values[i]={current:initial};return values[i];},useEffect:(effect:()=>void|(()=>void),deps:unknown[])=>{const i=index++;if(!dependencies[i]||deps.some((v,n)=>!Object.is(v,dependencies[i]![n]))) {dependencies[i]=deps;pending.push(()=>{cleanups[i]?.();cleanups[i]=effect();});}}};
  const testModule={exports:{} as {CookieConsent:()=>React.ReactElement<React.ComponentProps<typeof CookieConsentPanel>>|null}};
  const HTMLElementMock=class {};
  const context={module:testModule,exports:testModule.exports,require:(id:string)=>id==="react"?ReactHooks:id==="react/jsx-runtime"?jsxRuntime:id==="next/link"?{default:"a",__esModule:true}:id==="@/lib/google-cmp"?cmpModule:id==="@/lib/consent"?consentModule:(()=>{throw Error(id);})(),window,document,Event,HTMLElement:HTMLElementMock};
  const output=ts.transpileModule(fs.readFileSync("src/components/consent/CookieConsent.tsx","utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText;
  vm.runInNewContext(output,context);
  let tree:ReturnType<typeof testModule.exports.CookieConsent>=null;
  function flush(){for(let n=0;dirty&&n<20;n++){dirty=false;index=0;tree=testModule.exports.CookieConsent();const effects=pending;pending=[];effects.forEach(e=>e());}if(dirty)throw Error("render loop");return tree;}
  assert.ok(flush()); assert.equal(readConsent(),null);
  tree!.props.onSave(false);assert.equal(flush(),null);assert.equal(readConsent()?.analytics,false);
  openConsentPreferences();flush();assert.equal(tree!.props.preferences,true);assert.equal(tree!.props.analytics,false);
  tree!.props.onAnalytics(true);flush();tree!.props.onSave(tree!.props.analytics);assert.equal(flush(),null);assert.equal(readConsent()?.analytics,true);
  openConsentPreferences();flush();assert.equal(tree!.props.analytics,true);assert.ok(tree!.props.onClose);tree!.props.onClose!();assert.equal(flush(),null);assert.equal(readConsent()?.analytics,true);
  cleanups.forEach(cleanup=>cleanup?.());
});

test("F1: without any Google CMP, an explicit local yes loads GA (no wait, no inference)", () => {
  const b=browser(); saveConsent(buildConsent(true)); applyConsentServices(readConsent(),"G-TEST123");
  assert.equal(b.scripts.length,1); assert.equal(Reflect.get(b.win,"ga-disable-G-TEST123"),false);
});
test("applicable Google CMP still deciding suspends a local yes without reload or cookie deletion", () => {
  const b=browser(); b.cookies.set("_ga","keep"); saveConsent(buildConsent(true)); applyConsentServices(readConsent(),"G-TEST123");
  b.win.__nemCmp={api:true,gdprApplies:true,uiShown:true}; applyConsentServices(readConsent(),"G-TEST123");
  assert.equal(Reflect.get(b.win,"ga-disable-G-TEST123"),true); assert.equal(b.reloads,0); assert.equal(b.cookies.get("_ga"),"keep");
  b.win.__nemCmp={api:true,gdprApplies:true,uiShown:false,analytics:1}; applyConsentServices(readConsent(),"G-TEST123");
  assert.equal(Reflect.get(b.win,"ga-disable-G-TEST123"),false); assert.equal(b.scripts.length,1);
});
test("Google DENIED (analytics purpose still enabled) wins over a local yes: reload and GA cookies cleared", () => {
  const b=browser(); b.cookies.set("_ga","old"); b.cookies.set("__gads","keep"); saveConsent(buildConsent(true)); applyConsentServices(readConsent(),"G-TEST123");
  b.win.__nemCmp={api:true,gdprApplies:true,uiShown:false,analytics:2}; applyConsentServices(readConsent(),"G-TEST123");
  assert.equal(b.reloads,1); assert.equal(b.cookies.has("_ga"),false); assert.equal(b.cookies.get("__gads"),"keep");
  assert.deepEqual(b.calls.filter(c=>c[0]==="consent").at(-1)?.[2],{analytics_storage:"denied"});
});
test("Google GRANTED alone never authorizes statistics", () => {
  const b=browser(); b.win.__nemCmp={api:true,gdprApplies:true,uiShown:false,analytics:1};
  applyConsentServices(null,"G-TEST123"); saveConsent(buildConsent(false)); applyConsentServices(readConsent(),"G-TEST123");
  assert.equal(b.scripts.length,0); assert.equal(b.calls.some(c=>c[0]==="consent"&&(c[2] as Record<string,string>).analytics_storage==="granted"),false);
});
test("NOT_CONFIGURED / NOT_APPLICABLE leave the site banner as the only statistics authority", () => {
  for (const analytics of [3,4]) { const b=browser(); b.win.__nemCmp={api:true,gdprApplies:true,uiShown:false,analytics}; saveConsent(buildConsent(true)); applyConsentServices(readConsent(),"G-TEST123"); assert.equal(b.scripts.length,1); }
});
test("analytics_storage updates are deduplicated and re-asserted after another writer; ad signals never written", () => {
  const b=browser(); const dataLayer:unknown[][]=[["consent","default",{ad_storage:"denied",analytics_storage:"denied"}]];
  Object.assign(b.win,{dataLayer,gtag:(...args:unknown[])=>{b.calls.push(args);dataLayer.push(args);}});
  syncGoogleConsentMode(null); assert.equal(b.calls.length,0, "default already denied: no redundant update");
  saveConsent(buildConsent(false)); assert.equal(b.calls.length,0);
  dataLayer.push(["consent","update",{analytics_storage:"granted",ad_storage:"granted"}]); // another writer
  syncGoogleConsentMode(readConsent()); assert.deepEqual(b.calls.at(-1),["consent","update",{analytics_storage:"denied"}]);
  saveConsent(buildConsent(true)); assert.deepEqual(b.calls.at(-1),["consent","update",{analytics_storage:"granted"}]);
  assert.ok(b.calls.every(c=>Object.keys(c[2] as object).every(k=>k==="analytics_storage")));
});
test("legacy v2 records are ignored and removed on the next decision", () => {
  const b=browser(); b.storage.set("nem-consent-v2",JSON.stringify({...buildConsent(true),version:2})); assert.equal(readConsent(true),null);
  applyConsentServices(readConsent(),"G-TEST123"); assert.equal(b.scripts.length,0); saveConsent(buildConsent(false)); assert.equal(b.storage.has("nem-consent-v2"),false);
});
test("Google callback queue reads official enum values and TCF events", () => {
  const b=browser(); let status=0; const queue:Record<string,()=>void>[]=[]; let listener:((d:{eventStatus?:string;gdprApplies?:boolean},ok:boolean)=>void)|undefined;
  Object.assign(b.win,{googlefc:{callbackQueue:queue,getGoogleConsentModeValues:()=>({analyticsStoragePurposeConsentStatus:status})},__tcfapi:(_c:string,_v:number,cb:typeof listener)=>{listener=cb;}});
  Reflect.deleteProperty(b.win, "__nemCmp"); cmpModule.startGoogleCmp(); cmpModule.startGoogleCmp(); assert.equal(queue.length,2);
  assert.deepEqual(cmpModule.getCmpState(),{api:false,uiShown:false});
  queue[1].CONSENT_API_READY(); listener!({eventStatus:"cmpuishown",gdprApplies:true},true);
  assert.deepEqual(cmpModule.getCmpState(),{api:true,gdprApplies:true,uiShown:true});
  for (const value of [0,1,2,3,4]) { status=value; queue[0].CONSENT_MODE_DATA_READY(); assert.equal(cmpModule.getCmpState().analytics,value); }
  listener!({eventStatus:"useractioncomplete",gdprApplies:true},true); assert.equal(cmpModule.getCmpState().uiShown,false);
});
 test("withdrawing local analytics never deletes AdSense cookies",()=>{
 const b=browser(); b.cookies.set("__gads","keep"); b.cookies.set("__gpi","keep");
 applyConsentServices(buildConsent(false),"G-TEST123"); assert.equal(b.cookies.get("__gads"),"keep");assert.equal(b.cookies.get("__gpi"),"keep");
 });

test("public boundary reloads for AdSense even when analytics never loaded", () => {
  const b = browser();
  Object.assign(document, { querySelector: () => ({ id: "nem-adsense" }) });
  leavePublicPage();
  assert.equal(b.reloads, 1);
});

test("TCF choice refreshes Google values through the queue; reopening uses the supported queue", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const b = browser(); Reflect.deleteProperty(b.win, "__nemCmp");
  let status = 0, reopened = 0;
  let listener: ((data: { eventStatus: string; gdprApplies?: boolean }, success: boolean) => void) | undefined;
  const queue: Record<string, () => void>[] = [];
  Object.assign(b.win, {
    googlefc: { callbackQueue: queue, getGoogleConsentModeValues: () => ({ analyticsStoragePurposeConsentStatus: status }), showRevocationMessage: () => { reopened++; } },
    __tcfapi: (_command: string, _version: number, callback: typeof listener) => { listener = callback; },
  });
  cmpModule.startGoogleCmp();
  queue[1].CONSENT_API_READY();
  status = 2;
  listener!({ eventStatus: "useractioncomplete", gdprApplies: true }, true);
  t.mock.timers.tick(1);
  queue[2].CONSENT_MODE_DATA_READY();
  assert.equal(cmpModule.getCmpState().analytics, 2);
  cmpModule.reopenGoogleCmp();
  assert.equal(reopened, 0);
  queue[3].CONSENT_API_READY();
  assert.equal(reopened, 1);
});
