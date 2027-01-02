from PIL import Image, ImageDraw
from pathlib import Path
out=Path(__file__).resolve().parents[1]/'make/examples/vale-reference.png'
im=Image.new('RGB',(640,400));d=ImageDraw.Draw(im)
for y in range(400):
 c=tuple(int(a+(b-a)*min(1,y/190)) for a,b in zip((113,161,194),(219,233,233)))
 d.line((0,y,640,y),fill=c)
d.polygon([(0,170),(80,74),(150,158),(240,60),(335,170),(430,92),(540,160),(640,82),(640,400),(0,400)],fill='#8ca5aa')
d.polygon([(0,193),(90,132),(192,198),(280,137),(380,196),(480,145),(640,200),(640,400),(0,400)],fill='#6d8b82')
d.polygon([(0,228),(160,244),(280,225),(440,235),(640,214),(640,400),(0,400)],fill='#648b6b')
d.polygon([(293,265),(355,265),(456,400),(185,400)],fill='#4b8fa4')
def rect(x,y,w,h,c):d.rectangle((x,y,x+w,y+h),fill=c)
stone='#9ba7aa';roof='#36536a';dark='#243947'
rect(212,175,220,105,'#667b82')
d.polygon([(201,175),(244,126),(397,126),(443,175)],fill=roof)
for x in (122,433):
 rect(x,146,89,135,stone);d.polygon([(x-10,146),(x+44,84),(x+99,146)],fill=roof)
 for i in (26,52):rect(x+i,179,13,34,dark)
 for y in range(158,280,15):d.line((x+2,y,x+87,y),fill='#819196',width=1)
d.polygon([(293,280),(293,220),(302,205),(320,198),(338,205),(347,220),(347,280)],fill=dark)
d.polygon([(286,282),(354,282),(392,348),(248,348)],fill='#b6a493')
d.polygon([(248,348),(286,282),(286,274),(248,334)],fill='#667b82')
d.polygon([(392,348),(354,282),(354,274),(392,334)],fill='#667b82')
for x,y in [(51,241),(80,258),(570,241),(594,265)]:
 d.line((x,y-7,x,y+12),fill='#5c5949',width=4);d.polygon([(x-16,y+2),(x,y-39),(x+16,y+2)],fill='#354f4c')
im.save(out,optimize=True)
