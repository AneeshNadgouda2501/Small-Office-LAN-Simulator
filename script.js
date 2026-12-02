// NETSIM Version 3.0
// Educational browser simulation. It does not send real network traffic.

const devices = {
  pc1:{name:"PC 1",ip:"192.168.1.2",mac:"AA:BB:CC:00:00:01",online:true},
  pc2:{name:"PC 2",ip:"192.168.1.3",mac:"AA:BB:CC:00:00:02",online:true},
  pc3:{name:"PC 3",ip:"192.168.1.4",mac:"AA:BB:CC:00:00:03",online:true},
  pc4:{name:"PC 4",ip:"192.168.1.5",mac:"AA:BB:CC:00:00:04",online:true},
  server:{name:"Server",ip:"192.168.1.10",mac:"AA:BB:CC:00:00:05",online:true},
  switch:{name:"Central Switch",mac:"AA:BB:CC:00:00:06",online:true},
  router:{name:"Router",ip:"192.168.1.1",mac:"AA:BB:CC:00:00:07",online:true}
};

let packetCount=0;
let successfulPackets=0;
let busy=false;
let activity=[];

const source=document.getElementById("source");
const destination=document.getElementById("destination");
const result=document.getElementById("result");
const packetLayer=document.getElementById("packets");
const sendBtn=document.getElementById("sendBtn");
const pingBtn=document.getElementById("pingBtn");
const messageInput=document.getElementById("message");
const speedInput=document.getElementById("xraySpeed");
const stepModeInput=document.getElementById("xrayStepMode");
const nextStepBtn=document.getElementById("xrayNextBtn");
const xraySender=document.getElementById("xraySender");
const xrayReceiver=document.getElementById("xrayReceiver");
const xrayWire=document.getElementById("xrayWire");
const xrayDetail=document.getElementById("xrayDetail");
const xrayAlert=document.getElementById("xrayAlert");

const hostIds=["pc1","pc2","pc3","pc4","server"];

function log(message,type="info"){
  const time=new Date().toLocaleTimeString();

  activity.unshift({time,message,type});

  const entry=document.createElement("div");
  entry.className="log-entry "+type;
  entry.textContent=time+" | "+message;

  document.getElementById("logList").prepend(entry);
}

function updateDashboard(){
  const online=Object.values(devices).filter(d=>d.online).length;

  document.getElementById("onlineCount").textContent=online;
  document.getElementById("packetCount").textContent=packetCount;

  const rate=packetCount===0
    ?100
    :Math.round(successfulPackets/packetCount*100);

  document.getElementById("successRate").textContent=Math.min(rate,100)+"%";

  const header=document.getElementById("headerStatus");

  if(!devices.switch.online){
    header.textContent="NETWORK DOWN";
    header.style.color="#ff7c86";
  }
  else if(online<7){
    header.textContent="NETWORK DEGRADED";
    header.style.color="#ffb84d";
  }
  else{
    header.textContent="NETWORK ONLINE";
    header.style.color="#55dca4";
  }
}

function updateDeviceVisuals(){
  Object.keys(devices).forEach(id=>{
    const node=document.getElementById("node-"+id);

    if(node){
      node.classList.toggle("offline",!devices[id].online);
    }
  });

  hostIds.forEach(id=>{
    const link=document.getElementById("link-"+id);

    link.classList.toggle(
      "down",
      !devices[id].online||!devices.switch.online
    );
  });

  document.getElementById("link-router").classList.toggle(
    "down",
    !devices.router.online||!devices.switch.online
  );

  hostIds.forEach(id=>{
    const ipText=document.querySelector("#node-"+id+" .device-ip");

    if(ipText){
      ipText.textContent=devices[id].ip;
    }
  });

  updateDashboard();
}

function createDeviceControls(){
  const container=document.getElementById("deviceControls");
  container.innerHTML="";

  Object.keys(devices).forEach(id=>{
    const d=devices[id];
    const row=document.createElement("div");

    row.className="device-control";

    const details=document.createElement("div");

    const name=document.createElement("strong");
    name.textContent=d.name;

    const status=document.createElement("small");
    status.textContent=d.online?"ONLINE":"OFFLINE";
    status.style.color=d.online?"#55dca4":"#ff7c86";

    details.append(name,status);

    const button=document.createElement("button");

    button.textContent=d.online?"TURN OFF":"TURN ON";
    button.className=d.online
      ?"toggle-btn secondary"
      :"toggle-btn off";

    button.disabled=busy;

    button.addEventListener("click",()=>{
      toggleDevice(id);
    });

    row.append(details,button);
    container.append(row);
  });
}

function toggleDevice(id){
  if(busy)return;

  devices[id].online=!devices[id].online;

  log(
    devices[id].name+(devices[id].online?" restored":" disconnected"),
    devices[id].online?"success":"error"
  );

  createDeviceControls();
  updateDeviceVisuals();

  result.className="result";

  result.textContent=devices[id].name+" is now "+
    (devices[id].online?"online.":"offline.");
}

function animatePacket(linkId,reverse=false,duration=650){
  return new Promise(resolve=>{
    const path=document.getElementById(linkId);

    if(!path||path.classList.contains("down")){
      resolve(false);
      return;
    }

    const length=path.getTotalLength();

    const circle=document.createElementNS(
      "http://www.w3.org/2000/svg",
      "circle"
    );

    circle.setAttribute("r","8");
    circle.setAttribute("class","packet-dot");

    packetLayer.append(circle);

    const start=performance.now();

    function move(now){
      const progress=Math.min((now-start)/duration,1);

      const distance=reverse
        ?length*(1-progress)
        :length*progress;

      const point=path.getPointAtLength(distance);

      circle.setAttribute("cx",point.x);
      circle.setAttribute("cy",point.y);

      if(progress<1){
        requestAnimationFrame(move);
      }
      else{
        circle.remove();
        resolve(true);
      }
    }

    requestAnimationFrame(move);
  });
}

// Returns null when the path is healthy. Otherwise returns the user message,
// plus the OSI layer and side where the X-Ray trace has to stop.
function diagnoseConnection(from,to){
  if(from===to){
    return {
      message:"Source and destination must be different.",
      layer:3,
      side:"sender",
      reason:"Source and destination are the same host, so the IP header has no other network destination to send to."
    };
  }

  if(!devices[from].online){
    return {
      message:devices[from].name+" is offline.",
      layer:1,
      side:"sender",
      reason:devices[from].name+" is offline, so its network card cannot put a signal on the cable."
    };
  }

  if(!devices[to].online){
    // With the switch also down, the signal never gets past the sender's cable.
    const reachesSwitch=devices.switch.online;

    return {
      message:devices[to].name+" is offline.",
      layer:1,
      side:reachesSwitch?"receiver":"sender",
      reason:reachesSwitch
        ?"The link between the switch and "+devices[to].name+" is dead because "+devices[to].name+" is offline. The switch cannot deliver the bits."
        :"The central switch and "+devices[to].name+" are both offline. The bits cannot leave "+devices[from].name+"."
    };
  }

  if(!devices.switch.online){
    return {
      message:"Transmission failed. Central switch is offline.",
      layer:1,
      side:"sender",
      reason:"The central switch is offline, so the cable from "+devices[from].name+" has no live link. The bits cannot leave the sender."
    };
  }

  const ipFailure=checkIpConfiguration().find(item=>item.level==="fail");

  if(ipFailure){
    return {
      message:"IP configuration error. Run diagnostics and correct the IP settings.",
      layer:3,
      side:"sender",
      reason:"The IP header cannot be built correctly. "+ipFailure.text
    };
  }

  return null;
}

function validateConnection(from,to){
  const failure=diagnoseConnection(from,to);
  return failure?failure.message:null;
}

async function transmitPacket(from,to,duration,onSwitch){
  const first=await animatePacket("link-"+from,true,duration);

  if(!first)return false;

  if(onSwitch)onSwitch();

  return await animatePacket("link-"+to,false,duration);
}

function setBusy(value){
  busy=value;

  sendBtn.disabled=value;
  pingBtn.disabled=value;

  sendBtn.textContent=value
    ?"TRANSMITTING..."
    :"SEND PACKET";

  pingBtn.textContent=value
    ?"PLEASE WAIT..."
    :"PING TEST";

  messageInput.disabled=value;
  speedInput.disabled=value;
  stepModeInput.disabled=value;

  // NEXT STEP is only enabled while a step-mode trace is waiting for it.
  nextStepBtn.disabled=true;

  createDeviceControls();
}

function updatePacketDetails(from,to,type,status){
  document.getElementById("packetSourceIp").textContent=
    devices[from]?.ip||"-";

  document.getElementById("packetDestinationIp").textContent=
    devices[to]?.ip||"-";

  document.getElementById("packetType").textContent=type;
  document.getElementById("packetStatus").textContent=status;
}

async function sendPacket(){
  if(busy)return;

  const from=source.value;
  const to=destination.value;
  const failure=diagnoseConnection(from,to);
  const error=failure?failure.message:null;

  packetCount++;

  updatePacketDetails(
    from,to,"Data packet",error?"Failed":"In progress"
  );

  if(error){
    result.className="result error";
    result.textContent=error;

    updatePacketDetails(from,to,"Data packet","Failed");

    log("PACKET FAILED: "+error,"error");

    updateDashboard();

    setBusy(true);

    try{
      await traceFailure(startXray(buildFrame(from,to)),failure);
    }
    finally{
      setBusy(false);
    }

    return;
  }

  setBusy(true);

  try{
    const run=startXray(buildFrame(from,to));

    result.className="result";
    result.textContent="Packet created at "+devices[from].name;

    log(
      "Packet created: "+devices[from].ip+
      " -> "+devices[to].ip
    );

    document.getElementById("node-"+from).classList.add("active");

    await encapsulate(run);

    document.getElementById("node-"+from).classList.remove("active");

    result.textContent="Packet travelling through central switch...";

    showOnWire(run,run.frame.fromName+" → Switch");

    const delivered=await transmitPacket(
      from,to,run.speed.travel,
      ()=>showOnWire(run,"Switch → "+run.frame.toName)
    );

    if(delivered){
      result.textContent="Packet arrived. "+devices[to].name+" is decapsulating...";

      document.getElementById("node-"+to).classList.add("active");

      await decapsulate(run);

      successfulPackets++;

      result.textContent="SUCCESS: Packet delivered to "+devices[to].name;

      updatePacketDetails(from,to,"Data packet","Delivered");

      log(
        "SUCCESS: Packet delivered to "+devices[to].ip,
        "success"
      );

      setTimeout(()=>{
        document.getElementById("node-"+to).classList.remove("active");
      },500);
    }
    else{
      result.className="result error";
      result.textContent="Packet transmission failed.";

      updatePacketDetails(from,to,"Data packet","Failed");

      showWireMessage("Transmission interrupted.","broken");
      showXrayFailure({layer:1,reason:"The link went down while the frame was travelling."});

      log("Packet transmission interrupted.","error");
    }

    updateDashboard();
  }
  finally{
    setBusy(false);
  }
}

async function pingTest(){
  if(busy)return;

  const from=source.value;
  const to=destination.value;
  const error=validateConnection(from,to);

  if(error){
    packetCount+=4;

    result.className="result error";
    result.textContent="PING FAILED: "+error;

    updatePacketDetails(from,to,"ICMP echo simulation","Failed");

    log("PING FAILED: "+error,"error");

    updateDashboard();
    return;
  }

  setBusy(true);

  let received=0;
  const times=[];

  updatePacketDetails(
    from,to,"ICMP echo simulation","In progress"
  );

  log(
    "PING started: "+devices[from].ip+
    " -> "+devices[to].ip
  );

  for(let i=0;i<4;i++){
    packetCount++;

    result.textContent="PING request "+(i+1)+" of 4...";

    const start=performance.now();

    const sent=await transmitPacket(from,to);

    const reply=sent
      ?await transmitPacket(to,from)
      :false;

    if(reply){
      received++;
      successfulPackets++;

      const ms=Math.round(performance.now()-start);

      times.push(ms);

      log(
        "Reply from "+devices[to].ip+
        ": bytes=32, time="+ms+"ms",
        "success"
      );
    }

    await new Promise(r=>setTimeout(r,100));
  }

  const lost=4-received;
  const loss=lost/4*100;

  const average=times.length
    ?Math.round(times.reduce((a,b)=>a+b,0)/times.length)
    :0;

  result.className=received>0
    ?"result"
    :"result error";

  result.textContent=
    "PING COMPLETE | Sent: 4 | Received: "+
    received+" | Lost: "+lost+
    " | Loss: "+loss+"% | Average: "+
    average+"ms";

  updatePacketDetails(
    from,
    to,
    "ICMP echo simulation",
    received===4
      ?"4 replies received"
      :received+" replies received"
  );

  log(
    "PING completed. Received: "+received+
    "/4, Packet loss: "+loss+"%",
    received===4?"success":"error"
  );

  updateDashboard();
  setBusy(false);
}

function renderIpFields(){
  const area=document.getElementById("ipConfig");
  area.innerHTML="";

  hostIds.forEach(id=>{
    const wrap=document.createElement("div");
    wrap.className="ip-field";

    const label=document.createElement("label");
    label.htmlFor="ip-"+id;
    label.textContent=devices[id].name+" IP address";

    const input=document.createElement("input");
    input.id="ip-"+id;
    input.value=devices[id].ip;
    input.inputMode="decimal";
    input.placeholder="192.168.1.x";

    wrap.append(label,input);
    area.append(wrap);
  });
}

function isValidIPv4(ip){
  const parts=ip.trim().split(".");

  return parts.length===4&&
    parts.every(p=>
      /^\d{1,3}$/.test(p)&&
      Number(p)>=0&&
      Number(p)<=255
    )&&
    Number(parts[0])>0&&
    Number(parts[0])<224;
}

function checkIpConfiguration(){
  const checks=[];
  const ipMap={};

  hostIds.forEach(id=>{
    const ip=devices[id].ip.trim();

    if(!isValidIPv4(ip)){
      checks.push({
        level:"fail",
        text:devices[id].name+
          " has an invalid IPv4 address: "+ip
      });
      return;
    }

    if(
      ip==="192.168.1.0"||
      ip==="192.168.1.255"||
      ip==="192.168.1.1"
    ){
      checks.push({
        level:"fail",
        text:devices[id].name+
          " uses a reserved or gateway address: "+ip
      });
    }

    if(!ip.startsWith("192.168.1.")){
      checks.push({
        level:"fail",
        text:devices[id].name+
          " is outside the configured 192.168.1.0/24 subnet."
      });
    }

    if(ipMap[ip]){
      checks.push({
        level:"fail",
        text:"Duplicate IP address "+ip+
          " assigned to "+ipMap[ip]+" and "+devices[id].name+"."
      });
    }
    else{
      ipMap[ip]=devices[id].name;
    }
  });

  if(checks.length===0){
    checks.push({
      level:"ok",
      text:"No IP address errors or duplicate host addresses detected."
    });
  }

  checks.push({
    level:"ok",
    text:"Subnet mask: 255.255.255.0. Expected network: 192.168.1.0/24."
  });

  return checks;
}

function runDiagnostics(){
  const area=document.getElementById("diagnosticResults");
  area.innerHTML="";

  const checks=checkIpConfiguration();

  checks.forEach(check=>{
    const item=document.createElement("div");

    item.className="diagnostic-item "+
      (check.level==="fail"?"fail":
      check.level==="warn"?"warn":"");

    item.textContent=
      (check.level==="fail"?"ERROR: ":"OK: ")+check.text;

    area.append(item);
  });

  const failed=checks.filter(c=>c.level==="fail").length;

  log(
    "Diagnostics completed: "+
    (failed?failed+" issue(s) found":"no IP configuration issues"),
    failed?"error":"success"
  );
}

function applyIpSettings(){
  const proposed={};

  for(const id of hostIds){
    const value=document.getElementById("ip-"+id).value.trim();
    proposed[id]=value;
  }

  const previous={};

  hostIds.forEach(id=>{
    previous[id]=devices[id].ip;
    devices[id].ip=proposed[id];
  });

  const errors=checkIpConfiguration().filter(
    c=>c.level==="fail"
  );

  if(errors.length){
    hostIds.forEach(id=>{
      devices[id].ip=previous[id];
    });

    result.className="result error";

    result.textContent=
      "IP settings were not applied. Fix invalid, duplicate, reserved, or out-of-subnet addresses.";

    log(
      "IP configuration rejected. Address validation failed.",
      "error"
    );

    renderIpFields();
    runDiagnostics();
    return;
  }

  updateDeviceVisuals();
  renderIpFields();
  runDiagnostics();

  result.className="result";
  result.textContent="IP settings applied successfully.";

  log("IP configuration updated successfully.","success");
}

const osiInfo={
  7:["Application","Provides network services to user applications, such as web access and file transfer."],
  6:["Presentation","Formats data and may handle encryption, decryption and compression."],
  5:["Session","Establishes, manages and terminates communication sessions."],
  4:["Transport","Breaks data into segments and supports end-to-end delivery using TCP or UDP."],
  3:["Network","Uses logical IP addresses and determines how packets reach their destination."],
  2:["Data Link","Organizes bits into frames and uses MAC addresses for local delivery."],
  1:["Physical","Transmits raw bits as electrical, radio or optical signals."]
};

function setupOsi(){
  document.querySelectorAll(".osi-layer").forEach(button=>{
    button.addEventListener("click",()=>{
      document.querySelectorAll(".osi-layer").forEach(b=>{
        b.classList.remove("selected");
      });

      button.classList.add("selected");

      const [name,description]=osiInfo[button.dataset.layer];

      document.getElementById("osiExplanation").innerHTML=
        "<strong>Layer "+button.dataset.layer+", "+
        name+"</strong><p>"+description+"</p>";
    });
  });
}

// ---- Packet Journey X-Ray ----

const DEFAULT_MESSAGE="Hello from PC 1";

// layer: pause between layers (ms). travel: time per cable hop (ms).
const xraySpeeds={
  1:{name:"Slow",layer:1400,travel:1500},
  2:{name:"Normal",layer:700,travel:650},
  3:{name:"Fast",layer:250,travel:350}
};

// Layers 5 and 6 add no header of their own in the TCP/IP model.
const encapsulationOrder=[7,4,3,2,1];

const xrayLayers={
  7:{
    name:"Application",
    unit:"Data",
    help:"The application creates the actual message you want to deliver.",
    sending:f=>f.fromName+" creates the application data.",
    receiving:f=>"TCP header removed. "+f.toName+" now has the original message."
  },
  4:{
    name:"Transport",
    unit:"TCP header",
    help:"TCP uses port numbers to reach the right program and sequence numbers to keep data in order.",
    sending:()=>"A TCP header wraps the data, making a segment.",
    receiving:f=>"IP header removed. TCP reads destination port "+f.destinationPort+" and the sequence number."
  },
  3:{
    name:"Network",
    unit:"IP header",
    help:"IP addresses identify the sending and receiving hosts. A switch does not lower the TTL; only routers do.",
    sending:()=>"An IP header wraps the segment, making a packet.",
    receiving:f=>"Ethernet header and trailer removed. IP confirms the packet is for "+f.destinationIp+"."
  },
  2:{
    name:"Data Link",
    unit:"Ethernet header + FCS",
    help:"MAC addresses deliver the frame across the local network, and the FCS lets the receiver detect damage.",
    sending:()=>"An Ethernet header and an FCS trailer wrap the packet, making a frame.",
    receiving:f=>"Bits rebuilt into a frame. "+f.toName+" checks the destination MAC and the FCS."
  },
  1:{
    name:"Physical",
    unit:"Bit stream",
    help:"The frame travels along the cable as a stream of 1s and 0s carried by electrical signals.",
    sending:()=>"The whole frame becomes a stream of bits.",
    receiving:f=>"The bits arrive at "+f.toName+"."
  }
};

// Starts somewhere random, then advances by the number of bytes sent.
let nextSequence=1000+Math.floor(Math.random()*900000);
let xrayFrame=null;
let resumeStep=null;

function crc32(bytes){
  let crc=0xffffffff;

  for(const byte of bytes){
    crc^=byte;

    for(let i=0;i<8;i++){
      crc=(crc>>>1)^(0xedb88320&-(crc&1));
    }
  }

  return "0x"+((crc^0xffffffff)>>>0)
    .toString(16).toUpperCase().padStart(8,"0");
}

// Snapshot of every header value, taken once when SEND PACKET is clicked.
function buildFrame(from,to){
  const message=messageInput.value||DEFAULT_MESSAGE;
  const encoder=new TextEncoder();

  const frame={
    from,
    fromName:devices[from].name,
    toName:devices[to].name,
    message,
    bytes:encoder.encode(message),
    sourcePort:49152+Math.floor(Math.random()*16384),
    destinationPort:80,
    sequence:nextSequence,
    sourceIp:devices[from].ip,
    destinationIp:devices[to].ip,
    ttl:64,
    protocol:"TCP",
    sourceMac:devices[from].mac,
    destinationMac:devices[to].mac
  };

  frame.fcs=crc32(encoder.encode([
    frame.destinationMac,frame.sourceMac,
    frame.sourceIp,frame.destinationIp,frame.ttl,
    frame.sourcePort,frame.destinationPort,frame.sequence,
    message
  ].join("|")));

  nextSequence+=frame.bytes.length;

  return frame;
}

function payloadBits(frame){
  const bits=Array.from(
    frame.bytes.slice(0,4),
    b=>b.toString(2).padStart(8,"0")
  ).join(" ");

  return frame.bytes.length>4?bits+" …":bits;
}

function layerSummary(frame,layer){
  switch(layer){
    case 7:return frame.bytes.length+" bytes of data";
    case 4:return "Port "+frame.sourcePort+" → "+frame.destinationPort+" | Seq "+frame.sequence;
    case 3:return frame.sourceIp+" → "+frame.destinationIp+" | TTL "+frame.ttl+" | "+frame.protocol;
    case 2:return frame.sourceMac+" → "+frame.destinationMac;
    default:return "First "+Math.min(frame.bytes.length,4)*8+" payload bits";
  }
}

function layerFields(frame,layer){
  switch(layer){
    case 7:return [
      ["Data",frame.message],
      ["Size",frame.bytes.length+" bytes"],
      ["Encoding","UTF-8"]
    ];
    case 4:return [
      ["Source port",frame.sourcePort],
      ["Destination port",frame.destinationPort],
      ["Sequence number",frame.sequence]
    ];
    case 3:return [
      ["Source IP",frame.sourceIp],
      ["Destination IP",frame.destinationIp],
      ["TTL",frame.ttl],
      ["Protocol",frame.protocol]
    ];
    case 2:return [
      ["Source MAC",frame.sourceMac],
      ["Destination MAC",frame.destinationMac],
      ["EtherType","0x0800 (IPv4)"],
      ["FCS trailer (CRC-32, simulated)",frame.fcs]
    ];
    default:return [
      ["Bit stream (start of payload)",payloadBits(frame)],
      ["Same bytes in hex",Array.from(
        frame.bytes.slice(0,4),
        b=>b.toString(16).toUpperCase().padStart(2,"0")
      ).join(" ")],
      ["Medium","Ethernet cable (electrical signal)"]
    ];
  }
}

function makeElement(tag,className,text){
  const element=document.createElement(tag);

  if(className)element.className=className;
  if(text!==undefined)element.textContent=text;

  return element;
}

function showLayerDetail(layer){
  if(!xrayFrame)return;

  const info=xrayLayers[layer];
  const list=makeElement("dl");

  layerFields(xrayFrame,layer).forEach(([label,value])=>{
    list.append(
      makeElement("dt","",label),
      makeElement("dd","",String(value))
    );
  });

  xrayDetail.className="xray-detail l"+layer;

  xrayDetail.replaceChildren(
    makeElement("h3","","Layer "+layer+" · "+info.name+" ("+info.unit+")"),
    makeElement("p","muted",info.help),
    list
  );
}

function resetLayerDetail(){
  xrayDetail.className="xray-detail";

  xrayDetail.replaceChildren(
    makeElement("p","muted","Click any layer box to inspect its header fields.")
  );
}

function clickableLayer(element,layer){
  element.addEventListener("click",event=>{
    // Boxes are nested, so only the innermost clicked box should respond.
    event.stopPropagation();
    showLayerDetail(layer);
  });
}

// layers is ordered outermost first, so each box wraps the ones after it.
function buildLayerBox(frame,layers,options,index=0){
  const layer=layers[index];
  const info=xrayLayers[layer];
  const box=makeElement("div","xlayer l"+layer);
  const failed=options.failed===layer;

  if(index===0&&options.fresh)box.classList.add("fresh");
  if(failed)box.classList.add("failed");

  const head=makeElement("button","xlayer-head");
  head.type="button";

  head.append(
    makeElement("b","","L"+layer),
    makeElement("strong","",info.name+" · "+info.unit),
    makeElement("small","",failed
      ?"✕ Stopped here"
      :layerSummary(frame,layer))
  );

  box.append(head);

  if(!options.noContent){
    if(layer===7)box.append(makeElement("div","xdata",frame.message));
    if(layer===1)box.append(makeElement("code","xbits",payloadBits(frame)));
  }

  if(index+1<layers.length){
    box.append(buildLayerBox(frame,layers,options,index+1));
  }

  if(layer===2){
    const trailer=makeElement("button","xtrailer","Trailer · FCS "+frame.fcs);
    trailer.type="button";
    box.append(trailer);
  }

  clickableLayer(box,layer);

  return box;
}

function renderStack(container,frame,layers,options={}){
  container.replaceChildren(buildLayerBox(frame,layers,options));
}

function setXrayState(text,kind=""){
  const badge=document.getElementById("xrayState");

  badge.textContent=text;
  badge.className="xray-state "+kind;
}

function setXrayStatus(text){
  document.getElementById("xrayStatus").textContent=text;
}

function showWireMessage(text,kind=""){
  xrayWire.className="xray-wire "+kind;
  xrayWire.replaceChildren(makeElement("p","xray-empty",text));
}

function showOnWire(run,leg){
  const frame=run.frame;
  const segments=makeElement("div","xsegments");

  [[2,"ETH"],[3,"IP"],[4,"TCP"],[7,"DATA"],[2,"FCS"]].forEach(([layer,label])=>{
    const segment=makeElement("button","xsegment l"+layer,label);
    segment.type="button";
    clickableLayer(segment,layer);
    segments.append(segment);
  });

  const bits=makeElement("button","xbits l1",payloadBits(frame));
  bits.type="button";
  clickableLayer(bits,1);

  xrayWire.className="xray-wire travelling";

  xrayWire.replaceChildren(
    makeElement("p","xleg",leg),
    segments,
    makeElement("div","xcable"),
    bits
  );

  setXrayState("ON THE WIRE");
  setXrayStatus("The frame is on the wire: "+leg+". The switch forwards it using the destination MAC.");
}

function showXrayFailure(failure){
  setXrayState("FAILED","failed");
  setXrayStatus("Trace stopped.");

  xrayAlert.textContent=
    "FAILED AT LAYER "+failure.layer+" ("+
    xrayLayers[failure.layer].name+"): "+failure.reason;

  xrayAlert.hidden=false;
}

function startXray(frame){
  xrayFrame=frame;
  xrayAlert.hidden=true;
  resetLayerDetail();

  document.getElementById("xraySenderTitle").textContent=
    frame.fromName+" · Encapsulation";

  document.getElementById("xrayReceiverTitle").textContent=
    frame.toName+" · Decapsulation";

  xraySender.className="xray-stack";
  xraySender.replaceChildren();
  xrayReceiver.replaceChildren(makeElement("p","xray-empty","Nothing received yet."));
  showWireMessage("No frame in transit.");

  const reducedMotion=window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  document.getElementById("xrayPanel").scrollIntoView({
    behavior:reducedMotion?"auto":"smooth",
    block:"nearest"
  });

  return {
    frame,
    speed:xraySpeeds[speedInput.value],
    stepMode:stepModeInput.checked
  };
}

// Waits for the speed delay, or for NEXT STEP when step mode is on.
function waitForStep(run){
  if(!run.stepMode){
    return new Promise(r=>setTimeout(r,run.speed.layer));
  }

  nextStepBtn.disabled=false;

  // Disabled buttons drop focus; give it back so Enter keeps stepping.
  if(document.activeElement===document.body||document.activeElement?.disabled){
    nextStepBtn.focus({preventScroll:true});
  }

  return new Promise(r=>{
    resumeStep=r;
  });
}

function advanceStep(){
  if(!resumeStep)return;

  const resume=resumeStep;
  resumeStep=null;
  nextStepBtn.disabled=true;
  resume();
}

// Builds the sender stack from L7 down. Stops early at a sender-side failure.
async function encapsulate(run,failure){
  const layers=[];

  setXrayState("ENCAPSULATING");

  for(const layer of encapsulationOrder){
    layers.unshift(layer);

    const failed=failure?.side==="sender"&&failure.layer===layer;

    renderStack(xraySender,run.frame,layers,{
      fresh:true,
      failed:failed?layer:null
    });

    setXrayStatus("Sender L"+layer+": "+xrayLayers[layer].sending(run.frame));

    if(failed){
      showXrayFailure(failure);
      return;
    }

    await waitForStep(run);
  }
}

// Peels the receiver stack from L1 up until only the message is left.
async function decapsulate(run){
  const layers=[...encapsulationOrder].reverse();

  xraySender.classList.add("sent");
  showWireMessage("Frame arrived at "+run.frame.toName+".");
  setXrayState("DECAPSULATING");

  while(layers.length){
    const layer=layers[0];

    renderStack(xrayReceiver,run.frame,layers);
    setXrayStatus("Receiver L"+layer+": "+xrayLayers[layer].receiving(run.frame));

    if(layers.length===1)break;

    await waitForStep(run);

    xrayReceiver.firstElementChild.classList.add("peeling");
    await new Promise(r=>setTimeout(r,250));
    layers.shift();
  }

  setXrayState("DELIVERED","delivered");
}

async function traceFailure(run,failure){
  await encapsulate(run,failure);

  if(failure.side==="sender"){
    showWireMessage("Nothing was put on the wire.","broken");
    return;
  }

  // The destination link is dead: the frame gets as far as the switch.
  const leg=run.frame.fromName+" → Switch";

  showOnWire(run,leg);

  await animatePacket(
    "link-"+run.frame.from,true,run.speed.travel
  );

  showWireMessage("✕ Link Switch → "+run.frame.toName+" is down.","broken");

  renderStack(xrayReceiver,run.frame,[failure.layer],{
    failed:failure.layer,
    noContent:true
  });

  showXrayFailure(failure);
}

function exportLogs(){
  if(!activity.length){
    result.textContent="There are no activity logs to export.";
    return;
  }

  const rows=[
    ["Time","Event","Type"],
    ...activity.map(item=>[
      item.time,
      item.message,
      item.type
    ])
  ];

  const csv=rows.map(row=>
    row.map(value=>
      '"'+String(value).replace(/"/g,'""')+'"'
    ).join(",")
  ).join("\r\n");

  const blob=new Blob(
    [csv],
    {type:"text/csv;charset=utf-8;"}
  );

  const url=URL.createObjectURL(blob);

  const link=document.createElement("a");
  link.href=url;
  link.download="netsim-network-logs.csv";
  link.click();

  URL.revokeObjectURL(url);

  log("Activity log exported as CSV.","success");
}

document.getElementById("clearLogs").addEventListener("click",()=>{
  document.getElementById("logList").innerHTML="";
  activity=[];
  log("Activity log cleared.");
});

document.getElementById("saveIpBtn").addEventListener(
  "click",
  applyIpSettings
);

document.getElementById("diagnoseBtn").addEventListener(
  "click",
  runDiagnostics
);

document.getElementById("exportLogsBtn").addEventListener(
  "click",
  exportLogs
);

sendBtn.addEventListener("click",sendPacket);
pingBtn.addEventListener("click",pingTest);
nextStepBtn.addEventListener("click",advanceStep);

speedInput.addEventListener("input",()=>{
  document.getElementById("xraySpeedLabel").textContent=
    xraySpeeds[speedInput.value].name;
});

renderIpFields();
createDeviceControls();
setupOsi();
updateDeviceVisuals();
updateDashboard();

log("All network devices initialized.","success");
log("NETSIM Version 3.0 ready. Browser-based simulation only.");

console.log("NETSIM Version 3.0 loaded.");