"""Builds js/data.js from the plain-text lists in tools/source.

Inputs
  corebtr.txt        subject blocks, video parts, their QBank topics (Dr's own tracker)
  qtopics.txt        CoreBTR Questions tab: videos, PYQs, ZV Recommended, all excluding PYQs, then each topic QBank with the video part it belongs to
  qbank.txt          Marrow QBank modules with question counts
  pyq.txt            Marrow previous-year papers, questions per subject per year
  schema.txt         Marrow "important topics" with question counts
Output
  js/data.js         window.KADAM_DATA, everything the app needs offline

Question counts per video part are estimates: the app only shows "ZV Recommended"
and "PYQ" totals per subject, so they are shared out in proportion to each topic's size.
"""
import re, json, math, collections, os, sys
S=os.path.join(os.path.dirname(__file__),'source')
rd=lambda n:[l.rstrip('\n') for l in open(os.path.join(S,n)) if l.strip()]

# ---------- CoreBTR ----------
blocks=[];b=None
for l in rd('corebtr.txt'):
    if l.startswith('#'):
        c,name,pyq,zv,watched=l[1:].split('|');b=dict(id=c,name=name,pyq=int(pyq),zv=int(zv),w=int(watched),parts=[]);blocks.append(b)
    else:
        t,m,q=l.split('|');b['parts'].append([t,int(m),int(q)])
for b in blocks:
    tot=sum(p[2] for p in b['parts']);b['q']=tot
    for p in b['parts']:
        z=round(p[2]*b['zv']/tot); y=round(p[2]*b['pyq']/tot*(1-b['zv']/tot)); p[2:]=[p[2],z,y]

# ---------- CoreBTR Questions tab, exactly as the app lists it ----------
by={b['id']:b for b in blocks}
for l in rd('qtopics.txt'):
    if l.startswith('#'):
        c,v,py,zv,ex=l[1:].split('|');b=by[c];b.update(v=int(v),ex=int(ex),topics=[]);assert (b['pyq'],b['zv'])==(int(py),int(zv)),c
    else:
        t,q,p=l.rsplit('|',2);b['topics'].append([t,int(q),int(p)])
for b in blocks:
    assert b['pyq']+b['ex']==b['q'],b['id']
    for i,p in enumerate(b['parts']):assert sum(t[1] for t in b['topics'] if t[2]==i)==p[2],(b['id'],p)

# ---------- Marrow modules to CoreBTR blocks ----------
def rng(*a):
    o=set()
    for x in a:o|=set(range(x[0],x[1]+1)) if isinstance(x,tuple) else {x}
    return o
MAP={'Medicine':[('cvs',rng(1,(57,71))),('ren',rng(2,(50,56))),('end',rng((3,18))),('gi',rng((19,32))),('rhe',rng((33,41))),('res',rng((42,49))),('neu',rng((72,86))),('hem',rng((87,98))),('mic',rng((99,104)))],
'Pathology':[('pat',rng((1,13))),('imm',rng((14,17))),('hem',rng((18,34))),('cvs',rng((35,42))),('ren',rng((43,46))),('obg',rng(47)),('sur',rng(48,64)),('gi',rng((49,57))),('res',rng((58,60))),('end',rng((61,63))),('ort',rng(65,66)),('der',rng(67)),('neu',rng((68,71)))],
'Physiology':[('phy',rng((1,9),43)),('neu',rng((10,18))),('res',rng((19,25))),('cvs',rng((26,30))),('gi',rng((31,33))),('ren',rng((34,36))),('end',rng((37,40))),('obg',rng(41,42))],
'Pharmacology':[('pha',rng((1,8),54,57,(64,67))),('oph',rng(9)),('ren',rng(13,17)),('cvs',rng((10,12),(14,16))),('psy',rng(18,21,22,24,28)),('ane',rng((25,27))),('neu',rng(19,20,23,29,55)),('mic',rng((30,44))),('end',rng((45,50),52)),('obg',rng(51,53)),('rhe',rng(56)),('hem',rng((58,60))),('res',rng(61)),('gi',rng(62,63))],
'Microbiology':[('mic',rng((1,31))),('imm',rng((32,35)))]}
ONE=dict(OBG='obg',Paediatrics='ped',Orthopaedics='ort',Surgery='sur',Radiology='rad',Psychiatry='psy',Dermatology='der',Anaesthesia='ane',ENT='ent',Ophthalmology='oph',FMT='fmt',PSM='psm',Biochemistry='bio',Anatomy='ana')
mods=[];cur=None;n=0
for l in rd('qbank.txt'):
    if l[0]=='#':cur=l[1:];n=0;continue
    n+=1;t,q=l.rsplit('|',1)
    bl=ONE.get(cur) or next(c for c,s in MAP[cur] if n in s)
    t=re.sub(r'^\[Module (\d+) - (.*)\]$',lambda m:f'Module {m[1]} ({m[2]})',t)
    mods.append(dict(s=cur,n=n,t=t,q=int(q),b=bl,score=0))

# ---------- important topics to modules, by shared rare words ----------
STOP=set('and of the in with to other its from by disorders disorder diseases disease syndrome syndromes clinical features management pathophysiology types complications treatment general introduction basics adverse effects moa uses classification workup evaluation related conditions specific investigations diagnosis etiology system systems anatomy physiology risk factors drugs drug agents structure functions function i ii iii iv miscellaneous misc'.split())
SYN={'leukaemia':'leukemia','haemorrhage':'hemorrhage','oesophageal':'esophagus','esophageal':'esophagus','gastric':'stomach','cervical':'cervix','ovarian':'ovary','renal':'kidney','cardiac':'heart','thyroidectomy':'thyroid','hyperthyroidism':'thyroid','hypothyroidism':'thyroid','graves':'thyroid','hashimoto':'thyroid','hiv':'aids','antiretroviral':'retroviral','nrtis':'retroviral','myeloma':'myeloma','plasma':'myeloma','mi':'myocardial','ihd':'myocardial','gallbladder':'gall','bladder':'bladder','tb':'tuberculosis','burn':'burns','facial':'facial','ecg':'ecg','arrhythmias':'arrhythmia','arrythmic':'arrhythmia','arrhythmic':'arrhythmia','seizure':'epilepsy','seizures':'epilepsy','epileptics':'epilepsy','antiepileptics':'epilepsy','stroke':'stroke','hyperparathyroidism':'parathyroid','parathyroids':'parathyroid','parathyroidectomy':'parathyroid','hepatocellular':'liver','hepatitis':'hepatitis','ibd':'bowel','ibs':'bowel','ckd':'ckd','leprosy':'leprosy','lepra':'leprosy','vaccine':'vaccination','vaccines':'vaccination','immunization':'vaccination','sterilization':'sterilization','cholera':'vibrio','staphylococcus':'staphylococci','muscles':'muscle','nerves':'nerve','injuries':'injury','fractures':'fracture','tumors':'tumor','tumours':'tumor','neoplasms':'tumor','melanoma':'malignancies','twin':'multifetal','potentials':'potential','lymphomas':'lymphoma','anemias':'anemia','cataract':'lens','breastfeeding':'breastfeeding','antipsychotics':'psychotics','antidepressants':'antidepressant','opioids':'opioid','morphine':'opioid','fibrinolytics':'fibrinolytics','heparin':'anticoagulants','warfarin':'anticoagulants','diuretics':'diuretics','vitamin':'vitamins'}
def tok(x):
    w=[SYN.get(y,y) for y in re.findall(r'[a-z0-9]+',x.lower().replace("'s",'')) if len(y)>1]
    return {y for y in w if y not in STOP}
df=collections.Counter(w for m in mods for w in tok(m['t']+' '+m['s']))
N=len(mods);idf=lambda w:math.log(1+N/(1+df[w]))
sch=[(l.rsplit('|',1)[0],int(l.rsplit('|',1)[1])) for l in rd('schema.txt')]
miss=0
for t,c in sch:
    a=tok(t);best=[]
    for m in mods:
        k=a&tok(m['t'])
        if k:best.append((sum(idf(w) for w in k)/math.sqrt(1+len(tok(m['t']))),m))
    if not best:miss+=c;continue
    top=max(x for x,_ in best);hit=[m for x,m in best if x>=.8*top][:3]
    for m in hit:m['score']+=c/len(hit)
# ---------- tiers: 1 = second pass, 2 = June-July, 3 = only if weak ----------
def pick(pool,target,floor):
    got=0;out=[]
    for b in {m['b'] for m in pool}:
        g=sorted([m for m in pool if m['b']==b],key=lambda m:-m['score']);need=floor*sum(m['q'] for m in g);s=0
        for m in g:
            if s>=need:break
            out.append(m);s+=m['q'];got+=m['q']
    for m in sorted(pool,key=lambda m:-m['score']):
        if got>=target:break
        if m not in out:out.append(m);got+=m['q']
    return out
t1=pick(mods,5000,.2);r=[m for m in mods if m not in t1];t2=pick(r,4500,.15)
for m in mods:m['tier']=1 if m in t1 else 2 if m in t2 else 3
# Groups are frozen in groups.txt: a regrouped module would move cards that already have ticks on the phone.
frozen={tuple(l.split('|')[:2]):int(l.split('|')[2]) for l in rd('groups.txt')}
for m in mods:m['tier']=frozen.get((m['s'],str(m['n'])),m['tier'])
pyq={}
for l in rd('pyq.txt'):
    n_,v=l.split('|');v=list(map(int,v.split(',')));cols="A17 A18 A19 A20 N18 N19 N20 I21 N21 I22 N22 N23 I23 I24 N24 I25 N25 I26 N26".split();d=dict(zip(cols,v))
    pyq[n_]=[d['I23']+d['I24'],d['I25']+d['I26'],d['N22']+d['N23']+d['N24'],d['N25']+d['N26'],sum(v),d['A17']+d['A18']+d['A19']+d['A20'],d['N18']+d['N19']+d['N20']+d['N21'],d['I21']+d['I22']]
    assert sum(pyq[n_])-pyq[n_][4]==pyq[n_][4]
out=dict(blocks=[[b['id'],b['name'],b['w'],b['q'],b['zv'],b['pyq'],b['parts'],b['ex'],b['v'],b['topics']] for b in blocks],
 mods=[[m['s'],m['n'],m['t'],m['q'],m['b'],m['tier']] for m in mods],pyq=pyq,
 schema=[[t,c] for t,c in sorted(sch,key=lambda x:(-x[1],x[0]))])
open(os.path.join(os.path.dirname(__file__),'..','js','data.js'),'w').write('/* Generated by tools/build_data.py. Edit tools/source, not this file. */\nwindow.KADAM_DATA='+json.dumps(out,ensure_ascii=False,separators=(',',':'))+';\n')
if __name__=='__main__':
    q=lambda t:sum(m['q'] for m in mods if m['tier']==t)
    print('blocks',len(blocks),'parts',sum(len(b['parts']) for b in blocks),'min',sum(p[1] for b in blocks for p in b['parts']),'Q',sum(b['q'] for b in blocks),'zv',sum(b['zv'] for b in blocks),'pyq left',sum(p[4] for b in blocks for p in b['parts']))
    print('marrow',len(mods),sum(m['q'] for m in mods),'tiers',q(1),q(2),q(3),'unmatched',miss,'of',sum(c for _,c in sch))
