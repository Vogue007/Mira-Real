# Separa cada carta pronta em camadas para a holografia: arma (_s), fundo (_b), moldura e textos (_t) e traço (_l).
# Uso: python3 camadas.py <pasta NHskins com cartas/, mini/ e arte/>   registro.json diz onde cada arma fica na carta.
import cv2,numpy as np,json,os,sys
H0=os.path.dirname(os.path.abspath(__file__));D=os.path.join(sys.argv[1],'');O=os.path.join(H0,'../../assets/skins/');os.makedirs(O,exist_ok=True)
rd=lambda p:cv2.imread(D+p,cv2.IMREAD_UNCHANGED);reg=json.load(open(os.path.join(H0,'registro.json')));W,H=768,1152
def bl(a,s):return cv2.GaussianBlur(a.astype('float32'),(0,0),s)
poly=np.int32([(66,27),(706,27),(744,64),(744,1084),(702,1126),(64,1126),(26,1088),(26,66)])
inner=np.zeros((H,W),'float32');cv2.fillPoly(inner,[poly],1.0,cv2.LINE_AA);band=1-inner
box=np.zeros((H,W),'uint8')
for x0,y0,x1,y1 in((40,38,296,122),(588,60,724,106),(44,868,262,914),(40,910,728,1110)):box[y0:y1,x0:x1]=1
G22=np.int32([(12,275),(22,256),(90,290),(112,316),(125,300),(150,300),(186,325),(378,448),(378,420),(400,392),(432,400),(462,425),(482,455),(470,488),(545,545),(545,570),(576,595),(735,684),(764,702),(752,760),(690,868),(660,875),(626,852),(590,745),(536,672),(496,628),(470,650),(462,782),(384,768),(402,668),(330,632),(238,752),(152,692),(262,560),(290,500),(100,380),(80,345),(84,330)])
SZ={}
def save(n,k,im,q,size=None):
    if size:im=cv2.resize(im,size,interpolation=cv2.INTER_AREA)
    p=O+f'{n}_{k}.webp';cv2.imwrite(p,im,[cv2.IMWRITE_WEBP_QUALITY,q]);SZ[k]=SZ.get(k,0)+os.path.getsize(p)
for i in range(1,25):
    n=f'{i:02d}';c=rd(f'cartas/{n}.webp')[:,:,:3]
    if i==22:
        m=np.full((H,W),cv2.GC_BGD,'uint8');p=np.zeros((H,W),'uint8');cv2.fillPoly(p,[G22],1)
        m[cv2.dilate(p,np.ones((9,9)))>0]=cv2.GC_PR_FGD;m[cv2.erode(p,np.ones((17,17)))>0]=cv2.GC_FGD
        cv2.fillPoly(m,[np.int32([(588,700),(612,710),(655,760),(632,800)])],cv2.GC_PR_BGD)
        cv2.grabCut(rd('arte/22.webp')[:,:,:3],m,None,np.zeros((1,65)),np.zeros((1,65)),6,cv2.GC_INIT_WITH_MASK)
        f=((m==1)|(m==3)).astype('uint8');f=cv2.morphologyEx(f,cv2.MORPH_OPEN,np.ones((5,5)))
        nl,lb,st,_=cv2.connectedComponentsWithStats(f);f=(lb==1+st[1:,4].argmax()).astype('uint8');f=cv2.morphologyEx(f,cv2.MORPH_CLOSE,np.ones((5,5)))
        al=bl(cv2.erode(f,np.ones((3,3))),.8);rgb=c.copy()
    else:
        w=cv2.warpAffine(rd(f'arte/{"pintura" if i>22 else ""}{n}.webp'),np.float32(reg[n]),(W,H),flags=cv2.INTER_AREA);al=w[:,:,3]/255.;rgb=c.copy()
    # fora da silhueta, a cor da arma se estende um pouco para não vazar o fundo na borda
    hard=(al>.9).astype('uint8');near=cv2.dilate(hard,np.ones((9,9)))
    rgb=cv2.inpaint(rgb,((near>0)&(hard==0)).astype('uint8'),3,cv2.INPAINT_TELEA)
    sh=bl(cv2.warpAffine(al.astype('float32'),np.float32([[1,0,-14],[0,1,20]]),(W,H)),14)*.62
    if i>=22:sh*=.6
    A=al+(1-al)*sh;S=rgb*al[...,None]/np.maximum(A,1e-3)[...,None]
    sub=np.dstack([S,A*255]).clip(0,255).astype('uint8');sub[A<.004]=0
    # fundo: arte original quando existe; senão, a carta sem a arma, sem o texto e sem a moldura
    gm=cv2.dilate((al>.05).astype('uint8'),np.ones((13,13)))
    shm=(sh>.05).astype('uint8') if i<22 else gm*0
    miss=((gm|shm|box|cv2.dilate((band>.004).astype('uint8'),np.ones((9,9))))>0).astype('uint8')
    sm=cv2.inpaint(cv2.resize(c,(W//4,H//4),interpolation=cv2.INTER_AREA),cv2.dilate(cv2.resize(miss,(W//4,H//4),interpolation=cv2.INTER_NEAREST),np.ones((3,3))),6,cv2.INPAINT_NS)
    sm=cv2.resize(sm,(W,H),interpolation=cv2.INTER_CUBIC).astype('float32')
    if i>=22:
        a=rd(f'arte/{n}.webp')[:,:,:3].astype('float32')
        if i==22:
            q=cv2.resize(a.astype('uint8'),(W//2,H//2),interpolation=cv2.INTER_AREA);g2=cv2.dilate(cv2.resize(gm,(W//2,H//2),interpolation=cv2.INTER_NEAREST),np.ones((3,3)))
            q=cv2.resize(cv2.inpaint(q,g2,5,cv2.INPAINT_TELEA),(W,H),interpolation=cv2.INTER_CUBIC).astype('float32');z=bl(cv2.dilate(gm,np.ones((3,3))),2)[...,None].clip(0,1);a=a*(1-z)+q*z
        ok=(miss==0);k=np.median((c[ok].astype(float).sum(1)+3)/(a[ok].sum(1)+3));base=a*min(k,1.2)
        fe=bl(cv2.dilate(miss,np.ones((5,5))),3)[...,None].clip(0,1);bg=c*(1-fe)+base*fe;print(n,'ganho',k)
    else:
        fe=bl(cv2.dilate(miss,np.ones((3,3))),2)[...,None].clip(0,1);bg=c*(1-fe)+sm*fe
    bg=bg.clip(0,255)
    # moldura e textos, presos na borda: a faixa inteira + o que destoa do fundo dentro das caixas de texto
    dd=c.astype('float32')-bg;df=(dd if i>=22 else np.abs(dd)).max(2);lo=26 if i>=22 else 8;ta=np.clip((bl(df,.6)-lo)/34,0,1)*box*(1-(al>.02))
    if i>=22:  # fundo claro atrás do cabeçalho: marca e número levam junto um pedaço suave da arte, para não sumirem
        hb=np.zeros((H,W),'float32')
        for x0,y0,x1,y1 in((50,46,288,116),(594,66,718,102)):hb[y0:y1,x0:x1]=1
        ta=np.maximum(ta,np.clip(bl(hb,5)*1.6-.1,0,1))
    fa=np.maximum(band*1.0,ta);frame=np.dstack([c,fa*255]).clip(0,255).astype('uint8');frame[fa<.01]=0
    # traço para o brilho de tinta: bordas dentro da silhueta, escuro no branco
    gy=cv2.cvtColor(rgb,cv2.COLOR_BGR2GRAY);e=cv2.Canny(cv2.GaussianBlur(gy,(0,0),1.1),40,110);ln=255-(bl(cv2.dilate(e,np.ones((2,2))),.7)*(al>.8)).clip(0,255).astype('uint8')
    save(n,'s',sub,86);save(n,'b',bg.astype('uint8'),80,(512,768));save(n,'t',frame,88);save(n,'l',ln,55,(384,576))
    open(O+f'{n}.webp','wb').write(open(D+f'cartas/{n}.webp','rb').read());open(O+f'{n}_m.webp','wb').write(open(D+f'mini/{n}.webp','rb').read())
print({k:v//1024 for k,v in SZ.items()})
