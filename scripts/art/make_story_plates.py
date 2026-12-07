"""Render the five original 480 × 188 indexed-colour story illustrations.

Optional art source. Run this file with Pillow when changing a plate.
The game ships the lossless WebP exports and has no Pillow dependency.
"""
from pathlib import Path
from random import Random
from math import sin, cos, exp
from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parents[2] / "web" / "assets" / "images" / "story"
W, H = 480, 188
INK, DEEP, IRON, TRIM = "#101d25", "#1a2b33", "#36464a", "#75847b"
AMBER, LIGHT, LENS, MINT = "#c88e59", "#edd1a0", "#f1ab69", "#a4c2ab"


class Plate:
    def __init__(self, seed, base):
        self.rng = Random(seed)
        self.im = Image.new("RGB", (W, H), base)
        self.d = ImageDraw.Draw(self.im)

    def box(self, x, y, w, h, col):
        if w > 0 and h > 0:
            self.d.rectangle((int(x), int(y), int(x)+max(1,int(w))-1, int(y)+max(1,int(h))-1), fill=col)

    def poly(self, p, c):
        self.d.polygon(p, fill=c)

    def line(self, p, c, w=1):
        self.d.line(p, fill=c, width=w)

    def circle(self, x, y, r, c):
        self.d.ellipse((x-r, y-r, x+r, y+r), fill=c)

    def gradient(self, top, bottom):
        # Quantised, partially dithered transitions preserve the pixel palette.
        a=bytes.fromhex(top[1:]); b=bytes.fromhex(bottom[1:])
        palette=[tuple(round(x+(y-x)*i/26) for x,y in zip(a,b)) for i in range(27)]
        for y in range(H):
            s=y/(H-1)*26
            self.box(0,y,W,1,palette[int(s)])
            for x in range((y//2)%2,W,2):
                if self.rng.random()<s%1:
                    self.d.point((x,y), fill=palette[min(26,int(s)+1)])

    def ridge(self, base, amplitude, col, step=9):
        points=[(-5,H)]
        for x in range(-5,W+step+1,step):
            h=sin(x/37.0)*.47+sin(x/17.4)*.25+self.rng.uniform(-.55,.55)
            points.append((x,int(base+h*amplitude)))
        self.poly(points+[(W+1,H)],col)

    def dust(self,n,color,y1=0,y2=H):
        for _ in range(n):
            x=self.rng.randrange(W); y=self.rng.randrange(y1,y2)
            self.box(x,y,self.rng.choice((1,1,1,2)),1,color)

    def gleam(self,polygon,col,opacity):
        overlay=Image.new('RGBA',(W,H))
        ImageDraw.Draw(overlay).polygon(polygon, fill=tuple(bytes.fromhex(col[1:]))+(opacity,))
        self.im.paste(overlay,(0,0),overlay)

    def write(self,name):
        # Grade the lights in local 2% tone steps. This keeps the hard-edged
        # silhouettes readable while placing each plate's subject in light.
        lamps={'shore':(173,85,1.0),'vault':(224,79,.9),'crew':(213,71,.85),
               'directory':(219,90,1.0),'spire':(230,60,.7)}
        lx,ly,power=lamps[name];pixels=self.im.load();palette={}
        for y in range(H):
            for x in range(W):
                col=pixels[x,y]
                air=exp(-((x-lx)/123)**2-((y-ly)/107)**2)
                edge=((x-W*.5)/(W*.50))**2*.12+((y-H*.48)/(H*.53))**2*.14
                grain=self.rng.choice((-.006,0,0,.006))
                step=round((power*.18*air-edge-.035+grain)*52)
                key=(col,step)
                if key not in palette:
                    palette[key]=tuple(min(255,max(0,round(ch*(1+step/54)+(1 if k==0 else 0)*max(step,0)*.23))) for k,ch in enumerate(col))
                pixels[x,y]=palette[key]
        self.im.save(OUT/("story-"+name+".webp"), lossless=True, method=6)


def windows(p,x,y,ww,hh,base,shine):
    for yy in range(y,y+hh,6):
        for xx in range(x,x+ww,6):
            if p.rng.randrange(4):
                p.box(xx,yy,3,1,shine if p.rng.randrange(9)==0 else base)


def cloud(p,x,y,size,col,shine):
    outline=[(0,8),(9,7),(12,5),(23,5),(28,2),(36,1),(42,2),(45,3),
             (53,3),(58,5),(64,5),(70,7),(81,7),(84,9),(57,10),(29,10),(14,9)]
    p.poly([(int(x+a*size),int(y+b*size)) for a,b in outline],col)
    p.line([(int(x+a*size),int(y+b*size)) for a,b in outline[2:14]],shine)


def drone(p,x,y,s=1):
    def poly(coords,c):p.poly([(int(x+a*s),int(y+b*s)) for a,b in coords],c)
    for coords,c in [
        ([(-18,-5),(-16,-11),(-9,-17),(0,-19),(10,-17),(16,-12),(19,-5),(19,2),(15,10),(8,16),(2,18),(-5,18),(-15,11),(-19,3)],INK),
        ([(-17,-6),(-14,-11),(-8,-15),(0,-17),(7,-16),(15,-11),(17,-6),(12,-5),(3,-8),(-4,-8),(-12,-6)],"#b8bba6"),
        ([(-15,-9),(-8,-15),(1,-16),(6,-15),(-3,-14),(-9,-11)],"#e3d7b6"),
        ([(7,-15),(13,-12),(16,-8),(14,-7),(8,-10)],"#86938d"),
        ([(-17,3),(-9,7),(4,8),(17,4),(15,9),(8,15),(3,16),(-3,16),(-11,11)],"#82908c"),
        ([(-14,6),(-3,9),(4,8),(1,13),(-4,14),(-10,10)],"#adb3a3"),
        ([(-14,-2),(-7,-5),(2,-5),(12,-3),(15,-1),(8,1),(-5,1),(-13,0)],"#843e34"),
        ([(-12,-2),(-6,-3),(3,-3),(10,-2),(7,-1),(-6,-1)],LENS),
        ([(-7,-2),(-5,-3),(1,-3),(3,-2)],"#ffe0a2"),
    ]:poly(coords,c)
    p.box(x+4*s,y-14*s,2*s,s,AMBER)


def city():
    p=Plate(818,"#34484d");p.gradient("#354a51","#ac9d7d")
    # One pale disc sinks behind a drowned industrial district.
    p.circle(178,76,27,"#b6a78b");p.circle(178,76,23,"#c9b996")
    for x,y,s in [(-40,49,1.08),(46,40,.67),(99,69,.62),(155,83,.58),(289,31,.89),(361,59,1.12),(400,32,.58)]:
        cloud(p,x,y,s,"#788782","#87928a")
    for i in range(17):
        y=p.rng.randint(18,105);x=p.rng.randint(-18,460)
        p.box(x,y,p.rng.randint(7,34),1,"#72817d" if y<80 else "#9e9c8b")
    p.ridge(115,17,"#6d817d")
    for i in range(46):
        x=i*12+p.rng.randint(-4,4);y=p.rng.randrange(86,126); w=p.rng.randrange(5,15)
        p.box(x,y,w,45,"#586e70");p.box(x+1,y-3,w//2,3,"#627778")
    for i,(x,y,w) in enumerate([(8,78,20),(57,72,23),(90,109,28),(125,85,17),(188,90,20),(234,87,19),(270,62,29),(322,80,18),(355,89,26),(399,58,24),(453,69,18)]):
        p.box(x,y,w,138-y,"#42595e");p.box(x+2,y-4,w-6,4,"#466065")
        p.box(x+w-6,y,6,138-y,"#374f55");p.box(x,y,1,125-y,"#708079")
        if i%3==0:
            p.box(x+4,y-11,w-9,8,"#52686b");p.box(x+4,y-12,w-9,1,"#839085")
            p.line([(x+7,y-11),(x+6,y-17),(x+8,y-20)],"#51696d")
        elif i%3==1:
            p.poly([(x+1,y-4),(x+w-8,y-13),(x+w-5,y-3)],"#556d70")
            p.box(x+w-8,y-18,1,6,"#6e7e7c")
        else:
            for xx in [x+3,x+w-6]:p.box(xx,y-14,2,11,"#526b70")
        windows(p,x+2,y+8,w-5,136-y-7,"#637473","#aaa78b")
        for yy in range(y+8,130,12):
            p.line([(x+2,yy-3),(x+w-6,yy-3),(x+w-3,yy-1)],"#51696b")
        for yy in range(y+12,124,8):
            p.box(x+w-4,yy,1,2,"#5e7271")
    # Central command's ruined transmission mast, with broken catenaries.
    p.poly([(218,127),(225,90),(228,54),(232,46),(235,54),(238,94),(245,127)],"#334b50")
    p.box(229,30,3,20,"#42585c");p.box(228,28,4,2,"#cc9d76")
    for y,w in [(67,10),(74,13),(82,15),(100,20)]:
        p.box(231-w//2,y,w,2,"#7e8d83")
        p.line([(231-w//2,y+3),(230+w//2,y+7)],"#4b6366")
    p.box(221,55,20,3,"#556a6b");p.box(222,55,17,1,"#97a18f")
    p.line([(14,80),(55,95),(83,96),(127,85),(182,101),(212,91),(229,77)],"#617475")
    p.box(0,129,W,59,"#455e63")
    for _ in range(380):
        x=p.rng.randrange(W);y=p.rng.randrange(130,184)
        p.box(x,y,p.rng.randrange(1,14),1,p.rng.choice(["#526c70","#3e555c","#637976"]))
    # Foreground drowned quay and buoy cables provide scale for the patrol.
    p.poly([(0,134),(34,138),(34,142),(86,149),(121,160),(160,165),(187,173),(254,187),(0,188)],"#22353d")
    p.line([(0,134),(33,138),(85,149),(120,159),(198,176)],"#819089",1)
    for x,y,h in [(19,138,35),(66,148,25),(107,156,19),(147,168,13)]:
        p.box(x,y-h,3,h,DEEP)
    p.line([(20,105),(42,120),(68,124),(90,138),(108,137),(126,152),(148,155)],"#2c4249")
    p.gleam([(275,66),(282,66),(365,148),(326,144)],"#e9bf7a",39)
    p.gleam([(276,66),(280,66),(347,145),(329,144)],"#f4dca2",19)
    for _ in range(58):
        x=p.rng.randrange(304,369);y=p.rng.randrange(141,151)
        p.box(x,y,p.rng.randrange(1,5),1,"#8c9480")
    drone(p,280,64,.89);drone(p,334,82,.45)
    # Tide marks and a chipped inspection bollard on the partly flooded quay.
    p.box(42,131,7,11,"#2e4247");p.box(40,130,11,3,"#6a7770");p.box(44,130,2,1,"#bdab82")
    for i in range(72):
        x=p.rng.randrange(0,138);y=p.rng.randrange(146,182)
        if y>143+x*.16:p.box(x,y,p.rng.randrange(1,5),1,"#344a4e")
    p.ridge(182,6,INK);p.write("shore")


def vault():
    p=Plate(611,DEEP);p.gradient("#263b43","#53635e")
    # Flooded glass wall, riveted closure and submerged frame.
    for x in [-62,26,113,200,287,374,461]:
        p.poly([(x,0),(x+23,0),(x+72,90),(x+65,91)],"#40585a")
        p.box(x+22,3,2,105,"#31474c")
    p.dust(170,"#677a70",14,116)
    p.poly([(0,120),(210,100),(480,125),(480,188),(0,188)],"#283a3c")
    for x,y in [(14,61),(392,65)]:
        p.box(x,y,56,47,"#263a40");p.box(x+3,y+4,48,16,"#142830")
        for i in range(5):p.box(x+4+i*9,y+7,5,3,"#58726c" if i!=3 else "#b1765b")
    # Perspective cradle and shock-mounted black flight recorder.
    p.poly([(100,130),(239,103),(365,124),(236,166)],INK)
    p.poly([(107,129),(237,104),(357,124),(232,155)],"#61716a")
    p.poly([(110,133),(232,155),(231,162),(111,140)],"#364a4c")
    p.poly([(232,155),(357,124),(354,132),(231,163)],"#1d3034")
    top=[(152,75),(264,53),(325,69),(214,97)]
    front=[(152,75),(214,97),(214,145),(152,122)]
    side=[(214,97),(325,69),(325,115),(214,145)]
    p.poly([(147,73),(264,50),(329,66),(329,118),(214,149),(147,125)],"#101c23")
    p.poly(top,"#5a6764");p.poly(front,"#344548");p.poly(side,"#24383b")
    p.line([(152,76),(214,98),(325,70)],"#a6a899")
    p.poly([(166,75),(258,58),(303,69),(214,91)],"#39494b")
    p.line([(171,75),(258,60),(297,69)],"#72847c")
    # Cast corners wrap both faces.
    for a,b in [((152,76),(153,122)),((214,96),(214,143)),((324,70),(324,114))]:
        p.line([a,b],"#677874",3)
    p.line([(154,106),(213,127),(323,99)],INK,3)
    for x,y,dy in [(158,93,1),(167,109,1),(179,106,1),(218,128,-1),(289,110,-1),(303,99,-1),(302,110,-1),(270,118,-1)]:
        p.line([(x,y),(x+4,y+dy)],"#758278")
    for x,y in [(164,119),(201,132),(225,132),(314,107),(315,77),(212,99)]:
        p.box(x,y,2,2,"#9a9e8b");p.box(x+1,y+1,1,1,"#4b5e5d")
    p.poly([(224,76),(221,73),(222,68),(247,63),(254,65),(255,68),(251,69),(249,66),(228,70),(228,74)],"#1b2b31")
    p.line([(223,68),(247,63),(253,64)],"#8a9486")
    for i in range(5):
        p.line([(174+i*2,77+i//2),(188+i*2,74+i//2)],"#526463")
    for x,y,dx in [(155,83,1),(199,99,1),(220,100,-1),(304,78,-1)]:
        p.poly([(x,y),(x+8,y+dx*2),(x+8,y+13+dx*2),(x,y+13)],"#28373a")
        p.line([(x+2,y+2),(x+6,y+2+dx),(x+6,y+7+dx),(x+2,y+7)],"#b29e78",2)
    # Metal genome archive seal on the right face, seen edge-on.
    p.poly([(242,99),(286,88),(286,110),(242,122)],"#7f8c80")
    p.poly([(244,100),(284,90),(284,108),(244,119)],"#37494b")
    for i in range(23):
        x=251+i; y=105-i*.25
        for k in (-1,1):p.box(x,y+k*sin(i*.28)*4,2,2,"#c2c7aa")
        if not i%4:p.line([(x,y-sin(i*.28)*4),(x,y+sin(i*.28)*4)],"#8caa96")
    # The red release bolt is visibly closed; this isn't loose loot in the first room.
    p.line([(135,57),(150,60),(186,73),(187,98),(185,118),(189,129)],"#513d38",5)
    p.line([(135,56),(151,59),(187,72),(188,97),(186,118),(190,129)],"#c07559",2)
    p.box(180,99,12,11,"#513d39");p.box(183,101,7,2,"#ec9d6b")
    p.line([(26,147),(87,158),(126,156),(147,148)],"#6e7970",2)
    p.write("vault")


def diver(p,x,y,flip=False,amber=False):
    """3/4 head and shoulders, with hose, rim-lit glass and shoulder lamp."""
    sign=-1 if flip else 1
    def poly(coords,c):p.poly([(x+sign*a,y+b) for a,b in coords],c)
    def line(coords,c,w=1):p.line([(x+sign*a,y+b) for a,b in coords],c,w)
    rim="#bc875b" if amber else "#82a596";hilite="#e1b17b" if amber else "#b7c9ab"
    shadow="#715648" if amber else "#476963"
    poly([(-22,28),(-26,22),(-26,-1),(-22,-14),(-14,-23),(-5,-27),(6,-27),(16,-21),(22,-11),(24,2),(20,12),(13,21),(22,26),(27,41),(26,55),(-30,55),(-29,39)],INK)
    poly([(-22,1),(-20,-12),(-13,-21),(-4,-24),(6,-24),(13,-21),(19,-14),(21,-7),(15,-9),(-4,-7),(-12,-1),(-14,12),(-19,13)],rim)
    poly([(-19,-11),(-12,-21),(-5,-23),(6,-23),(10,-20),(0,-20),(-9,-16),(-15,-10)],hilite)
    poly([(-7,-4),(0,-7),(14,-7),(20,-3),(21,4),(16,13),(0,15),(-8,11),(-11,4)],"#102831")
    poly([(-6,-1),(1,-4),(13,-4),(17,-2),(18,2),(15,8),(1,11),(-6,7)],"#438083")
    poly([(-5,0),(0,-3),(13,-3),(15,-1),(6,0),(2,3),(-4,4)],"#cdd8b5")
    poly([(11,2),(18,-1),(16,7),(10,9)],"#76a9a2")
    poly([(-15,8),(-10,14),(0,17),(15,15),(11,20),(2,22),(-6,20),(-15,18)],shadow)
    line([(-17,2),(-22,9),(-22,22),(-14,29),(9,30),(16,24)],"#78928b",2)
    poly([(-20,25),(-11,29),(2,31),(18,25),(24,33),(25,41),(15,43),(9,37),(-4,40),(-14,35),(-27,39),(-25,31)],rim)
    poly([(-11,30),(8,32),(5,38),(-3,38),(-13,34)],shadow)
    line([(-26,39),(-15,36),(-6,42),(8,42),(14,38),(22,46)],"#3a5052",3)
    poly([(-27,10),(-32,13),(-33,43),(-30,48),(-25,47),(-23,15)],"#263b42")
    line([(-31,17),(-29,14),(-26,14)],"#92a49a",2);line([(15,32),(20,31)],LIGHT,2)
    poly([(-23,-8),(-18,-12),(-15,-12),(-14,-7),(-17,0),(-23,3)],"#4e6563")
    line([(-23,-7),(-18,-11),(-16,-11)],hilite)
    line([(-18,9),(-16,11),(-15,14)],hilite)
    line([(-12,-17),(-6,-20),(1,-21)],rim)
    line([(3,-17),(9,-17),(13,-14)],shadow);line([(15,-12),(18,-10)],hilite)
    line([(3,-2),(1,1),(-2,2)],"#deead6")
    for ax,ay in [(-18,21),(-15,24),(-12,26),(3,22),(6,21),(10,19)]:
        line([(ax,ay),(ax+2,ay-1)],"#93a39a")
    # Air inlet, stitched webbing, stitched chest patch, helmet serial stripes.
    poly([(-15,36),(-10,37),(-10,49),(-17,50),(-19,45)],"#405357")
    line([(-16,39),(-13,39),(-13,44),(-17,45)],"#9ca799")
    line([(2,40),(7,39),(9,41),(8,47),(1,48),(0,45)],"#506664")
    line([(2,42),(6,42)],AMBER);line([(1,45),(5,45)],"#9ca799")
    for xx,yy in [(1,-22),(5,-21),(9,-20)]:line([(xx,yy),(xx+2,yy+1)],hilite)
    line([(-29,24),(-25,23)],"#708783");line([(-30,37),(-27,36)],"#526b68")


def embark():
    p=Plate(172,DEEP);p.gradient("#547376","#244149")
    # Dock window and a submerged station visible on the far side.
    p.poly([(84,0),(158,0),(130,117),(70,155),(32,155)],"#47696c")
    p.ridge(120,15,"#405b60");p.ridge(139,18,"#364e56")
    for x,y,w in [(45,95,26),(90,103,18),(126,96,38),(354,98,34),(370,86,17)]:
        p.box(x,y,w,38,"#344f54");p.box(x+3,y-4,w-6,4,"#58716f");windows(p,x+2,y+4,w-5,8,"#65827b","#a89e78")
    p.dust(150,"#688984",15,108)
    for x in [20,437]:
        p.box(x,18,15,145,"#24383f");p.box(x,20,3,139,"#6d8279")
        p.poly([(x,21),(x+17,21),(x+57,0),(x+44,0)],IRON)
    p.poly([(0,0),(480,0),(480,14),(331,12),(314,20),(20,20),(0,34)],"#203239")
    p.line([(38,20),(302,20),(312,16)],"#889689")
    p.box(202,10,59,4,"#43595a");p.box(218,14,31,2,LIGHT)
    for x in [36,400]:
        for y in (32,58,84,109):p.box(x,y,2,2,"#8e9b8d")
    for y in (32,38,44):p.box(375,y,30-(y-32),2,"#506c6d")
    # Left service umbilical and dockside pressure wheel.
    p.line([(31,23),(41,31),(43,77),(50,91),(57,96),(67,96)],"#324749",3)
    p.line([(32,24),(41,32),(41,73)],"#69837b")
    p.circle(37,120,7,"#344b4d");p.circle(37,120,5,"#69827b");p.circle(37,120,3,"#344b4d")
    p.line([(31,120),(43,120)],"#81948b")
    p.box(0,138,W,50,"#23363a");p.box(0,138,W,3,"#849288")
    for x in range(-51,480,38):p.line([(x+26,142),(x,188)],"#395053")
    # Two independent silhouettes looking towards one another and the sea.
    diver(p,207,92,False);diver(p,280,96,True,True)
    p.box(47,136,58,22,"#263b3f");p.line([(44,137),(80,125),(119,128),(102,137)],"#61746e",3)
    p.box(0,157,W,3,"#172a32")
    for x in range(13,480,76):
        p.box(x,158,4,30,"#192a2f");p.box(x+2,158,1,24,"#4d605c")
    p.write("crew")


def desk():
    p=Plate(990,DEEP);p.gradient("#25383c","#50635e")
    # Worktop with sloping edges and a bank of quiet instruments.
    p.poly([(0,58),(250,31),(480,48),(480,188),(0,188)],"#485b55")
    for i in range(32):
        x=p.rng.randrange(W);y=p.rng.randrange(64,187);p.line([(x,y),(x+p.rng.randrange(5,28),y-1)],"#516359")
    p.poly([(46,60),(154,47),(204,55),(92,73)],"#23373c")
    p.line([(65,59),(151,49),(157,50)],"#a4b0a0",2)
    for i in range(7):p.box(90+i*11,62-i,4,2,"#83a394" if i<6 else LIGHT)
    # Labels, stamped bolts and a spare grease pencil.
    p.line([(304,65),(334,56),(339,56)],"#a7aa90",2);p.line([(334,56),(338,55)],INK)
    for xx,yy in [(52,61),(144,50),(184,55),(87,69)]:p.box(xx,yy,2,1,"#b2b399")
    # The folded facility directory seen from directly above.
    p.poly([(124,70),(276,47),(373,109),(197,152),(117,83)],"#2e413e")
    p.poly([(118,65),(277,45),(363,105),(196,146),(118,81)],"#bdbea0")
    p.poly([(123,66),(207,56),(234,85),(161,105)],"#a6b398")
    p.poly([(207,56),(276,47),(310,71),(234,85)],"#c4c5a6")
    p.poly([(161,105),(234,85),(271,122),(197,141)],"#b6bb9d")
    p.poly([(234,85),(310,71),(357,104),(271,122)],"#bcc4a4")
    for y in [69,76,84,93,103,113,124,134]:
        x=126+(y-65);p.line([(x,y),(min(351,255+(y-65)),y-18)],"#9aa78f")
    for x in [141,172,206,237,263]:
        p.line([(x,64-(x-140)//8),(x+67,129-(x-140)//5)],"#9ca991")
    # Trace from black-box outlet to the command station junction.
    p.line([(164,88),(190,83),(197,87),(204,86),(222,102),(247,97),(255,103),(286,96),(295,87),(310,84)],"#926946",3)
    p.line([(164,87),(190,82),(197,86),(204,85),(222,101),(247,96),(255,102),(286,95),(295,86),(310,83)],"#d29058")
    for x,y in [(163,87),(223,101),(311,83)]:
        p.circle(x,y,4,"#796f53");p.circle(x,y,2,"#d9ad74")
    p.line([(260,63),(273,61),(284,68),(270,71),(258,66),(260,63)],"#6c8172")
    for i in range(3):p.line([(185+i*4,113+i*3),(202+i*5,109+i*3)],"#79907d")
    p.line([(127,68),(149,66),(156,70),(134,73),(127,68)],"#7e8d7c")
    for i in range(3):p.line([(265+i*2,114+i),(277+i*2,111+i)],"#7f8d7b")
    for px,py in [(174,78),(188,75),(208,77),(274,83),(179,101),(193,110),(280,96),(218,123)]:
        p.line([(px,py),(px+5,py-1),(px+7,py+1),(px+2,py+2),(px,py)],"#8e9d88")
    # A gloved fingertip points at the traced junction.
    p.poly([(400,175),(357,162),(335,145),(331,138),(316,132),(305,123),(303,118),(295,115),(286,107),(285,102),(289,100),(296,102),(313,111),(325,116),(329,112),(342,116),(348,113),(355,115),(364,124),(373,139),(412,153)],"#192d33")
    p.poly([(290,102),(296,105),(313,114),(327,120),(331,114),(342,118),(349,116),(355,119),(366,129),(366,139),(356,151),(337,143),(323,132),(314,130),(305,121),(304,117),(295,112)],"#708783")
    p.line([(289,103),(296,105),(303,110)],"#b0ba9f",2)
    p.line([(327,120),(340,125),(344,130)],"#465d5d",2);p.line([(339,120),(348,124),(354,131)],"#4b6261",2)
    p.poly([(346,155),(369,135),(408,150),(423,174),(410,187),(386,187)],"#63756c")
    p.line([(348,156),(371,136),(375,138)],"#a7ab8d",2);p.write("directory")


def citadel():
    p=Plate(324,"#253d46");p.gradient("#46666d","#203542")
    for x,y,w in [(-30,0,38),(143,-1,19),(301,0,31),(367,0,14)]:
        p.poly([(x,y),(x+w,y),(x+w-66,129),(x-83,159)],"#42646a")
    p.ridge(119,27,"#3c575c");p.ridge(140,33,"#324d54");p.dust(155,"#607f7d",9,110)
    p.poly([(65,148),(96,139),(150,136),(190,117),(225,115),(258,121),(285,112),(328,128),(382,136),(417,154),(480,166),(480,188),(0,188),(0,162)],"#253b42")
    # Layered pressure chambers and the distinctive central transmission mast.
    for x,y,w,h in [(133,106,42,27),(163,93,38,45),(193,97,66,43),(260,99,46,43),(303,107,36,29)]:
        p.poly([(x-4,y+7),(x+7,y-2),(x+w-5,y-2),(x+w+4,y+8),(x+w+4,y+h),(x-4,y+h)],"#192e37")
        p.box(x,y+7,w,h-9,"#354c50");p.line([(x-1,y+5),(x+8,y),(x+w-6,y)],"#708578")
        p.box(x+3,y+13,w-6,4,"#263b41")
        for xx in range(x+7,x+w-5,7):p.box(xx,y+13,4,2,"#c39366" if xx%4 else "#6d8981")
    p.poly([(205,109),(208,78),(216,71),(217,58),(225,50),(235,50),(243,61),(243,71),(250,78),(251,109)],"#1e323a")
    p.poly([(207,100),(212,79),(220,76),(242,77),(246,84),(249,100)],"#4e6563")
    p.box(218,62,23,9,"#8f806b");p.box(221,64,17,3,LIGHT)
    p.box(226,26,4,25,"#233c42");p.box(227,24,2,2,"#dea875")
    p.line([(195,104),(227,39),(264,105)],"#677b72")
    for y in [76,84,92,102]:p.box(216,y,24,2,"#273d42")
    for y in [88,95,103]:
        for x in [216,223,230,237]:p.box(x,y,3,1,"#8b9a89")
    p.line([(185,87),(185,78),(198,78),(202,82),(206,82)],"#5d746e",2)
    p.line([(244,82),(252,80),(276,80),(280,85),(280,96)],"#748078",2)
    for x in [158,165,287,291,298,300]:p.box(x,115,1,9,"#71847b")
    p.line([(154,140),(171,132),(204,131),(236,125),(267,130),(312,129),(349,141)],"#849184")
    p.ridge(155,17,"#24363d"); p.ridge(175,20,"#1a2d35")
    for x,y in [(26,141),(47,147),(426,153)]:
        p.line([(x-5,y+40),(x,y),(x-4,y-7)],"#182b32",3)
    drone(p,327,75,.55)
    p.write("spire")


if __name__=="__main__":
    for render in (city,vault,embark,desk,citadel):render()
