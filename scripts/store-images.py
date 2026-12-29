"""Run only on an ephemeral Codemagic simulator machine, never on a device."""
import json, os, subprocess as sp, time, zipfile
from pathlib import Path

dest = Path(os.environ["SCREEN_DIR"])
assert os.environ.get("CI") and not Path(".git").exists() and dest.is_absolute()
def sim(*args):
    return sp.check_output(["xcrun","simctl",*args],text=True).strip()

def device(osname, names):
    def runtime():
        return [r["identifier"] for r in json.loads(sim("list","runtimes","-j"))["runtimes"]
                if r["isAvailable"] and r["name"].startswith(osname)]
    if not runtime():
        sp.run(["xcodebuild","-downloadPlatform",osname],check=True)
    types = json.loads(sim("list","devicetypes","-j"))["devicetypes"]
    for name in names:
        for t in reversed(types):
            if name in t["name"]:
                for rt in reversed(runtime()):
                    try:
                        return sim("create","Store"+osname,t["identifier"],rt)
                    except sp.CalledProcessError:
                        continue
    raise RuntimeError(osname+" simulator unavailable")

def shoot(udid, name):
    sim("io",udid,"screenshot",str(dest/(name+".png")))

phone=device("iOS",["iPhone 17 Pro Max","iPhone 16 Pro Max","iPhone 15 Pro Max"])
watch=device("watchOS",["46mm","Ultra","45mm"])
sim("pair",watch,phone)
for udid in (phone,watch):
    sim("bootstatus",udid,"-b")

swift=Path("ios/App/BraceWatch/BraceWatch.swift")
watch_source=swift.read_text()
activation="WCSession.default.delegate = self\n        WCSession.default.activate()"
guard="guard !pending else { return }"
assert activation in watch_source and guard in watch_source
swift.write_text(watch_source.replace(activation, """
        let now = Date().timeIntervalSince1970 * 1000
        state = Snapshot(data:["index":8, "total":24, "goal":22, "theme":"green",
            "english":ProcessInfo.processInfo.arguments.contains("english"),
            "start":now-735000, "until":now+1065000])
""").replace(guard,"return"))
sp.run(["xcodebuild","-quiet","-project","ios/App/App.xcodeproj","-scheme","App",
        "-configuration","Debug","-destination","platform=iOS Simulator,id="+phone,
        "-derivedDataPath","Derived","CODE_SIGNING_ALLOWED=NO","build"],check=True)
products=Path("Derived/Build/Products")
watchapp=next(products.glob("*watchsimulator/BraceWatch.app"))
sim("install",watch,str(watchapp))
bundle="se.braceyourself.app"
for lang in ["sv","en"]:
    sim("launch","--terminate-running-process",watch,bundle+".watchkitapp","english" if lang=="en" else "swedish")
    time.sleep(6)
    shoot(watch,lang+"-watch")

app=products/"Debug-iphonesimulator/App.app"
main=app/"public/js/app.js"
source=main.read_text()
fixture="""
import {setup as sampleSetup, defaults as sampleDefaults} from './store.js';
import {todayStr as sampleDay,addDays as sampleAdd} from './dates.js';
const date=sampleDay();
ctx.state=sampleSetup(sampleDefaults(),{total:24,current:8,interval:7,wearGoal:22,startedOn:sampleAdd(date,-5),changeTime:'20:00'});
Object.assign(ctx.state.settings,{lang:'LANGUAGE',mode:'dark',theme:'green',deferNotifications:true});
ctx.state.wearSince=+new Date(sampleAdd(date,-54)+'T00:00:00');
ctx.state.appointments=[{id:'sample',date:sampleAdd(date,3),time:'14:30',title:'LANGUAGE'==='sv'?'Tandläkarbesök':'Dentist appointment'}];
ctx.state.notes[7]={marks:{upper:{1:{kind:'pain',level:2},7:{kind:'gap',level:2}}}};
ctx.tab='SCREEN';
localStorage.setItem('braceyourself.trayRotated','1');
"""
try:
    sim("status_bar",phone,"override","--time","9:41","--batteryState","charged","--batteryLevel","100")
except sp.CalledProcessError:
    pass
for lang in ["sv","en"]:
    for screen in ["idag","logg","schema","pause"]:
        demo=fixture.replace("LANGUAGE",lang).replace("SCREEN","idag" if screen=="pause" else screen)
        script=source.replace("\napplyLook(ctx.state.settings);","\n"+demo+"\napplyLook(ctx.state.settings);")
        assert script!=source
        if screen=="pause":
            script+="\nsetTimeout(()=>actions['take-out'](),1800);"
        main.write_text(script)
        sim("install",phone,str(app))
        sim("launch","--terminate-running-process",phone,bundle)
        name=lang+"-"+screen
        # Cold simulator launches can show only the status bar (~86 KB).
        for attempt in range(12):
            time.sleep(10 if attempt==0 else 5)
            shoot(phone,name)
            size=(dest/(name+".png")).stat().st_size
            print(name,attempt+1,size,flush=True)
            if size>200_000:
                time.sleep(4)  # let the pause dialog and animations settle
                shoot(phone,name)
                if (dest/(name+".png")).stat().st_size>200_000:
                    break
        else:
            raise RuntimeError("Blank simulator screenshot: "+name)
with zipfile.ZipFile(dest/"screens.zip","w") as archive:
    for f in dest.glob("*.png"):
        archive.write(f,f.name)
