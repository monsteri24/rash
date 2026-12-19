"use strict";
const templates = [
  ["Clicker game", "clicker.py", "Charge the reactor in 20 seconds.", `import tkinter as tk
from time import monotonic

root = tk.Tk()
root.title("Pulse • Reactor sprint")
root.geometry("440x460")
root.configure(bg="#091522")
points = power = 0
cost = 15
started = None

def label(text, size, color):
    item = tk.Label(root, text=text, font=("Segoe UI", size, "bold"),
                    bg="#091522", fg=color)
    item.pack(pady=8)
    return item

def refresh():
    score.config(text=f"{points} energy")
    pulse.config(text=f"CHARGE   +{power}")
    upgrade.config(text=f"Boost power • {cost} energy",
                   state="normal" if points >= cost else "disabled")

def reset():
    global points, power, cost, started
    points, power, cost, started = 0, 1, 15, None
    clock.config(text="Press charge to start")
    pulse.config(state="normal")
    restart.pack_forget()
    refresh()

def tick():
    left = max(0, 20 - (monotonic() - started))
    clock.config(text=f"{left:.1f} seconds")
    if left:
        root.after(50, tick)
    else:
        clock.config(text="Time up!")
        pulse.config(state="disabled")
        upgrade.config(state="disabled")
        restart.pack(pady=6)

def charge():
    global points, started
    if started is None:
        started = monotonic()
        tick()
    points += power
    refresh()

def boost():
    global points, power, cost
    if points >= cost:
        points -= cost
        power += 2
        cost *= 2
        refresh()

label("P U L S E", 18, "#55f3df")
clock = label("", 13, "#a5bedd")
score = label("", 30, "white")
pulse = tk.Button(root, command=charge, bg="#55f3df", fg="#091522",
                  font=("Segoe UI", 18, "bold"), width=16, height=2, relief="flat")
pulse.pack(pady=12)
upgrade = tk.Button(root, command=boost, bg="#223553", fg="white", padx=12, pady=8)
upgrade.pack()
restart = tk.Button(root, text="Play again", command=reset)
reset()
root.mainloop()
`],
  ["Digital clock","clock.py","A live desktop clock.",`import tkinter as tk
from time import strftime

window = tk.Tk()
window.title("Midnight")
face = tk.Label(window, bg="#091522", fg="#62efdf",
                font=("Consolas", 48), padx=32, pady=24)
face.pack()

def tick():
    face.config(text=strftime("%H:%M:%S"))
    window.after(250, tick)

tick()
window.mainloop()
`],
  ["Dice roller","dice.py","Roll two dice with a button.",`import tkinter as tk
from random import randint

window = tk.Tk()
window.title("Dice")
result = tk.Label(window, text="Ready", font=("Segoe UI", 30), width=12)
result.pack(pady=15)

def roll():
    a, b = randint(1, 6), randint(1, 6)
    result.config(text=f"{a} + {b} = {a+b}")

tk.Button(window, text="Roll", command=roll, width=15).pack(pady=12)
window.mainloop()
`]
];
function presetTool() {
  if (!allowed("presets")) return;
  tool("Presets");
  hint("Python · Tkinter");
  for (const [title,name,description,source] of templates) {
    add(panelBody,"h3",title);
    hint(description);
    btn(panelBody,"Create "+name,()=>{
      let file = name, n = 2;
      while ([...docs.values()].some(d=>d.name===file)) file=name.replace(".py","_"+n+++".py");
      makeDoc(file,source,{original:""});
      status("Save and run with Python 3 · Tkinter required");
    },"primary");
  }
  hint("Run in Rash stops after 30 seconds. Launch your saved Python file separately for longer sessions.");
}
function chatChoice() {
  tool("Chat");
  hint("Choose how to connect.");
  btn(panelBody,"Text chat",()=>chatLobby(false),"primary");
  btn(panelBody,"Voice chat",()=>chatLobby(true));
}
function chatLobby(voice) {
  if (!allowed(voice?"voice":"projectChat")) return;
  tool("Chat");
  add(panelBody,"h3",voice?"Voice chat":"Text chat");
  if (!signed()) return;
  hint("Use the same Companion server. Share your invite only with people you trust.");
  if(voice) hint("Two people · audio passes through Companion. Joining requests microphone access. Leaving the panel ends the call.");
  const code=field("Invite code");
  action("Join chat",()=>connectChat(voice,code.value.trim(),false));
  action("Create chat",()=>connectChat(voice,"",true),true);
  btn(panelBody,"Back",chatChoice);
}
async function connectChat(voice,code,host) {
  if(!host && !/^[0-9a-f]{48}$/.test(code)) throw Error("Enter a valid invite code.");
  tool("Chat");
  let done=false, stream, watchdog, timer, audio, last=0;
  const note=hint("Connecting…");
  const stop=()=>{
    done=true;
    clearTimeout(timer);clearTimeout(watchdog);
    stream?.getTracks().forEach(t=>t.stop());
    if(audio && audio.state!=="closed")audio.close().catch(()=>{});
    if(voice && code)api("voiceLeave",{code,mode:"voice"}).catch(()=>{});
  };
  disposeTool=stop;
  btn(panelBody,voice?"End call":"Leave chat",chatChoice);
  const fail=e=>{if(!done){stop();note.textContent=e.message || "Connection ended.";}};
  try {
    const mode=voice?"voice":"text";
    if(host) code=(await api("chatCreate",{mode})).code;
    if(done)return;
    const invite=field("Private invite code","text",code);
    invite.readOnly=true;
    invite.onclick=()=>invite.select();
    const send=data=>api("chatSend",{code,mode,data});
    const messages=add(panelBody,"div","","messages");
    messages.setAttribute("role","log");
    if (voice) {
      if(!navigator.mediaDevices?.getUserMedia) throw Error("Microphone unavailable. Use a secure connection.");
      await api("voiceJoin",{code,mode});
      if(done)return;
      audio=new AudioContext({sampleRate:16000});
      await audio.resume();
      if(done)return;
      stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true},video:false});
      if(done){stop();return;}
      const track=stream.getAudioTracks()[0];
      track.onended=()=>fail(Error("Microphone disconnected"));
      const mute=btn(panelBody,"Mute",()=>{track.enabled=!track.enabled;mute.textContent=track.enabled?"Mute":"Unmute";});
      const source=audio.createMediaStreamSource(stream);
      const processor=audio.createScriptProcessor(4096,1,1);
      source.connect(processor);
      processor.connect(audio.destination);
      let sending=false, playAt=0;
      note.textContent="Microphone on · waiting for peer";
      processor.onaudioprocess=async e=>{
        if(done||sending)return;
        sending=true;
        try{
          const data=e.inputBuffer.getChannelData(0);
          const pcm=new Int16Array(data.length);
          for(let i=0;i<data.length;i++)pcm[i]=Math.round(32767*Math.max(-1,Math.min(1,data[i])));
          const packet=track.enabled?btoa(String.fromCharCode(...new Uint8Array(pcm.buffer))):"";
          watchdog=setTimeout(()=>fail(Error("Connection timed out.")),12000);
          const reply=await api("voiceFrame",{code,mode,packet,last});
          if(done)return;
          clearTimeout(watchdog);
          note.textContent=reply.connected?"Voice · connected":"Microphone on · waiting for peer";
          for(const frame of reply.frames){
            last=frame.id;
            const bytes=Uint8Array.from(atob(frame.packet),c=>c.charCodeAt(0));
            if(bytes.length!==8192)continue;
            const samples=new Int16Array(bytes.buffer);
            const buffer=audio.createBuffer(1,4096,16000);
            const channel=buffer.getChannelData(0);
            for(let i=0;i<4096;i++)channel[i]=samples[i]/32768;
            if(playAt>audio.currentTime+0.9)continue;
            const player=audio.createBufferSource();
            player.buffer=buffer;
            player.connect(audio.destination);
            playAt=Math.max(audio.currentTime+0.03,playAt);
            player.start(playAt);
            playAt+=buffer.duration;
          }
        }catch(e){fail(e);}finally{sending=false;}
      };
      return;
    } else {
      note.textContent="Text chat · messages kept in memory";
      const input=field("Message");
      input.maxLength=1000;
      const submit=action("Send",async()=>{
        const value=input.value.trim();
        if(value){await send(value);if(input.value.trim()===value)input.value="";}
      },true);
      input.onkeydown=e=>{if(e.key==="Enter"&&!e.isComposing)submit.click();};
    }
    async function poll(){
      if(done)return;
      try{
        const r=await api("chatRead",{code,mode,last});
        if(done)return;
        for(const m of r.messages){
          last=m.id;
          if(!voice){
            const row=add(messages,"p");
            add(row,"b",m.name);
            row.append(document.createTextNode(m.data));
            while(messages.children.length>100)messages.firstChild.remove();
            messages.scrollTop=messages.scrollHeight;
          }
        }
        timer=setTimeout(poll,700);
      }catch(e){fail(e);}
    }
    poll();
  } catch(e){fail(e);}
}
window.addEventListener("pagehide",()=>disposeTool());
