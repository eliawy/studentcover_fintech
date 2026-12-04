
(() => {
  const get=id=>document.getElementById(id);
  const panel=get("support-panel"), toggle=get("open-support"), input=get("support-input"), log=get("support-log");
  const topics=[
    [/\b(cancel|switch|kündig|kuendig|wechsel)/i,"This demo can’t cancel a policy. Check the existing policy’s terms and deadline, and verify replacement cover before requesting a switch. If you want to rehearse an individual situation, open the adviser."],
    [/\b(status|response|reply|answers?|request|quote|pending|waiting|antwort|angebot|antrag)\b/i,"Open Insurance dashboard after creating a sample request. A receipt only confirms arrival. A sample quote is not cover. Look for the policy or an explicit decision as a separate update."],
    [/\b(documents?|send|submit|proof|certificate|attach|einreich|unterlagen|nachweis)\b/i,"Use Review request to check what will go to each sample recipient. The enrolment certificate is optional. If you use it, preview the fields before sharing. For real requests, use the recipient’s official checklist."],
    [/\b(health|ehic|s1|exemption|insurance need|krank|befreiung|pflicht)\b/i,"Your arrival profile records where you live, work and are currently insured. The planner points you to the relevant guidance. It does not confirm whether Swiss cover or an exemption applies."],
    [/\b(cover|policy|travel|flat|liability|contents|reise|hausrat|haftpflicht)\b/i,"Start with the policies you already have. Check who is insured, where and for what dates and events. Use the sample case to see how a trip limit can change the comparison."],
    [/\b(start|begin|example|sample|getting|profile|anfang|beispiel)\b/i,"Select Start your plan to use a blank profile. To practise with fictional dates and policy terms, expand Try a sample exchange case. Neither path sends a request on its own."],
    [/\b(privacy|personal|saved|data|stored|datenschutz|daten)\b/i,"This support panel uses local scripted replies and does not send your question anywhere. Use fictional details for the planner and adviser demo."],
  ];
  let opened=false;
  function add(role, text){
    const msg=document.createElement("p"), from=document.createElement("strong");
    from.textContent=role;msg.append(from,document.createTextNode(text));log.append(msg);
    while(log.children.length>31)log.firstElementChild.remove();
    log.scrollTop=log.scrollHeight;
  }
  function open() {
    panel.hidden=false;toggle.setAttribute("aria-expanded","true");
    if(!opened){opened=true;add("Support","I can help you start a plan, find what to send, or check a request. Please use fictional details.");}
    input.focus();
  }
  function close(restore=true) {
    panel.hidden=true;toggle.setAttribute("aria-expanded","false");
    if(restore)toggle.focus();
  }
  function reply(value){
    if(!value)return;
    add("You",value);
    const german=/\b(ich|was|wie|wo|kann|muss|möchte)\b/i.test(value);
    if(german){add("Support","Die Hilfetexte im Demo-Chat sind auf Englisch. Use the topics below, or open your adviser for a conversation in German.");return;}
    const match=topics.find(([pattern])=>pattern.test(value));
    add("Support",match?.[1]||"I can help with the planner steps, documents, cover checks or the sample request status. For a question about your own situation, use Talk to your adviser.");
  }
  toggle.onclick=()=>panel.hidden?open():close();
  get("support-close").onclick=()=>close();
  panel.addEventListener("keydown",e=>{if(e.key==="Escape"){e.preventDefault();close();}});
  panel.querySelectorAll("[data-help]").forEach(b=>b.onclick=()=>reply(b.dataset.help));
  get("support-form").onsubmit=e=>{e.preventDefault();reply(input.value.trim());input.value="";input.focus()};
  get("support-adviser").onclick=()=>{close(false);get("open-adviser").click()};
  get("reset").addEventListener("click",()=>{log.replaceChildren();opened=false;close(false);get("planner-update").hidden=true;});
  document.addEventListener("studentcover-demo-update",e=>{
    get("planner-update").hidden=false;get("planner-update-text").textContent=e.detail;
  });
  get("planner-update-close").onclick=()=>{get("planner-update").hidden=true};
})();

