"""Build the current-user installer from a staged Rash Windows directory."""
from pathlib import Path
import subprocess,os,sys
here=Path(__file__).resolve().parent
stage=Path(sys.argv[1]).resolve() if len(sys.argv)>1 else here.parent.parent/"Rash-V2-Windows"
os.chdir(here)
for f in ['Rash.exe','WebView2Loader.dll','Companion/node.exe','Companion/server.cjs','Companion/plans.js','Start-Companion.cmd','THIRD-PARTY.txt','LUE-MINUT.txt']:
    if not (stage/f).is_file(): raise SystemExit('Missing '+f)
items=sorted(stage.rglob('*'))
if any(p.is_symlink() or any(c in str(p) for c in '"$\n') for p in items):raise ValueError('Unsafe staging path')
def win(p):return str(p.relative_to(stage)).replace('/','\\')
with open('remove.nsh','w',encoding='utf8') as out:
    for p in reversed(items):
        print(('Delete' if p.is_file() else 'RMDir')+' "$INSTDIR\\'+win(p)+'"',file=out)
subprocess.run([os.environ.get('MAKENSIS','makensis'),('-D' if os.name!='nt' else '/D')+'STAGE='+str(stage),'Rash.nsi'],check=True)
