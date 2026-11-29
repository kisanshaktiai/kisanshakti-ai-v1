import json,sys,re,os
ROOT=os.path.join(os.getcwd(),'src/i18n/locales/')
def walk(o,p=()):
    for k,v in o.items():
        if isinstance(v,dict): yield from walk(v,p+(k,))
        else: yield p+(k,),v
def src(bundle): return [(k,v) for k,v in walk(json.load(open(ROOT+'en/'+bundle+'.json',encoding='utf-8')))]
def dump(bundle):
    for i,(k,v) in enumerate(src(bundle)):
        if not isinstance(v,str): print(i+1,'NONSTR',k,v); continue
        print(v.replace('\n','\\n'))
def build(bundle,lang):
    S=src(bundle); lines=open(f'scripts/i18n/work/{bundle}.{lang}.txt',encoding='utf-8').read().rstrip('\n').split('\n')
    assert len(lines)==len(S),(lang,len(lines),len(S))
    out={}; bad=[]
    for idx,((k,v),t) in enumerate(zip(S,lines)):
        t=t.strip()
        if t=='=': t=v if isinstance(v,str) else ''
        elif re.fullmatch(r'=\d+',t): t=lines[int(t[1:])-1].strip()
        t=t.replace('\\n','\n')
        if isinstance(v,str):
            if sorted(re.findall(r'\{\{\w+\}\}',v))!=sorted(re.findall(r'\{\{\w+\}\}',t)): bad.append(('.'.join(k),v,t))
            if not t: bad.append(('.'.join(k),'EMPTY'))
            val=t
        else: val=v
        d=out
        for part in k[:-1]: d=d.setdefault(part,{})
        d[k[-1]]=val
    if bad:
        for b in bad[:8]: print('BAD',lang,b)
        raise SystemExit(1)
    os.makedirs(ROOT+lang,exist_ok=True)
    raw=open(ROOT+'en/'+bundle+'.json',encoding='utf-8').read(); ind=len(re.match(r'\{\n( +)',raw).group(1))
    open(ROOT+lang+'/'+bundle+'.json','w',encoding='utf-8').write(json.dumps(out,ensure_ascii=False,indent=ind)+('\n' if raw.endswith('\n') else ''))
    print('ok',lang,bundle,len(lines))
if __name__=='__main__':
    if sys.argv[1]=='dump': dump(sys.argv[2])
    else:
        for l in sys.argv[3:]: build(sys.argv[2],l)
