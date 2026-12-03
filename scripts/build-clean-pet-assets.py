from pathlib import Path
from PIL import Image
import json,sys
source=Path(sys.argv[1]) if len(sys.argv)>1 else Path('public/pet/samoyed-puppy/aligned-v3/source-atlas.png')
root=Path('public/pet/samoyed-puppy');old=root/'aligned-v2';out=root/'aligned-v3';out.mkdir(exist_ok=True)
atlas=Image.open(source).convert('RGBA');atlas.save(out/'source-atlas.png')
def bbox(im):return im.getchannel('A').point(lambda a:255 if a>128 else 0).getbbox()
index=0
for motion,count in [('idle',5),('happy',5),('tired',4)]:
 strip=Image.new('RGBA',(560*count,560),(0,0,0,0))
 for i in range(count):
  original=Image.open(old/f'{motion}-{i}.webp').convert('RGBA');ob=bbox(original)
  x0=round((index%4)*atlas.width/4);x1=round((index%4+1)*atlas.width/4)
  y0=round((index//4)*atlas.height/4);y1=round((index//4+1)*atlas.height/4)
  frame=atlas.crop((x0,y0,x1,y1));nb=bbox(frame)
  assert nb
  crop=(max(0,nb[0]-6),max(0,nb[1]-6),min(frame.width,nb[2]+6),min(frame.height,nb[3]+6))
  scale=min((ob[2]-ob[0])/(nb[2]-nb[0]),(ob[3]-ob[1])/(nb[3]-nb[1]))
  tile=frame.crop(crop);tile=tile.resize((round(tile.width*scale),round(tile.height*scale)),Image.Resampling.LANCZOS)
  px=round((ob[0]+ob[2])/2-((nb[0]+nb[2])/2-crop[0])*scale);py=round(ob[3]-(nb[3]-crop[1])*scale)
  result=Image.new('RGBA',(560,560),(0,0,0,0));result.alpha_composite(tile,(px,py))
  result.save(out/f'{motion}-{i}.webp',lossless=True,method=6)
  strip.alpha_composite(result,(i*560,0));index+=1
 strip.save(out/f'{motion}.webp',lossless=True,method=6)
 Image.open(out/f'{motion}-0.webp').save(out/f'poster-{motion}.webp',lossless=True,method=6)
manifest={'version':'aligned-v3','cell':560,'idleFrames':5,'happyFrames':5,'tiredFrames':4,'source':'Image generation tool edge-only repair of the original 14-frame atlas; no dark contour','alignment':'Mapped to original per-frame opaque bounds and baseline','prompt':'Remove only the charcoal cutout fringe around each puppy. Preserve all 14 poses, same character, expressions and red scarf, with natural white fur fading to transparent alpha. Keep 4x4 cells and last two cells empty; no outline, halo, shadows, food, text or props.'}
(out/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2),encoding='utf-8')
# QA composites only, never used as app assets.
for version in ['aligned-v2','aligned-v3']:
 im=Image.open(root/version/'idle-0.webp').convert('RGBA');bg=Image.new('RGBA',im.size,'#fff4ee');bg.alpha_composite(im);bg.save(Path('outputs/edge-cleanup')/f'{version}-check.png')
print('Exported',index,'frames')
