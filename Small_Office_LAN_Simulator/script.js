// NETSIM Version 3.0
// Educational browser simulation. It does not send real network traffic.

const devices = {
  pc1:{name:"PC 1",ip:"192.168.1.2",online:true},
  pc2:{name:"PC 2",ip:"192.168.1.3",online:true},
  pc3:{name:"PC 3",ip:"192.168.1.4",online:true},
  pc4:{name:"PC 4",ip:"192.168.1.5",online:true},
  server:{name:"Server",ip:"192.168.1.10",online:true},
  switch:{name:"Central Switch",online:true},
  router:{name:"Router",ip:"192.168.1.1",online:true}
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

function animatePacket(linkId,reverse=false){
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

    const duration=650;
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

function validateConnection(from,to){
  if(from===to){
    return "Source and destination must be different.";
  }

  if(!devices[from].online){
    return devices[from].name+" is offline.";
  }

  if(!devices[to].online){
    return devices[to].name+" is offline.";
  }

  if(!devices.switch.online){
    return "Transmission failed. Central switch is offline.";
  }

  const diagnostics=checkIpConfiguration();

  if(diagnostics.some(item=>item.level==="fail")){
    return "IP configuration error. Run diagnostics and correct the IP settings.";
  }

  return null;
}

async function transmitPacket(from,to){
  const first=await animatePacket("link-"+from,true);

  if(!first)return false;

  return await animatePacket("link-"+to,false);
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
  const error=validateConnection(from,to);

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
    return;
  }

  setBusy(true);

  result.className="result";
  result.textContent="Packet created at "+devices[from].name;

  log(
    "Packet created: "+devices[from].ip+
    " -> "+devices[to].ip
  );

  document.getElementById("node-"+from).classList.add("active");

  await new Promise(r=>setTimeout(r,250));

  document.getElementById("node-"+from).classList.remove("active");

  result.textContent="Packet travelling through central switch...";

  const delivered=await transmitPacket(from,to);

  if(delivered){
    successfulPackets++;

    result.textContent="SUCCESS: Packet delivered to "+devices[to].name;

    updatePacketDetails(from,to,"Data packet","Delivered");

    document.getElementById("node-"+to).classList.add("active");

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

    log("Packet transmission interrupted.","error");
  }

  updateDashboard();
  setBusy(false);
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

renderIpFields();
createDeviceControls();
setupOsi();
updateDeviceVisuals();
updateDashboard();

log("All network devices initialized.","success");
log("NETSIM Version 3.0 ready. Browser-based simulation only.");

console.log("NETSIM Version 3.0 loaded.");