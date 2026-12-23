import json,sys
for l in open(sys.argv[1]):
    r=json.loads(l); print('=====',r['m'],r['prof'],r.get('duree'),r.get('mort',''))
    for k,v in r.get('phases',{}).items():
        if not v['ok']: print('  KO',k,v.get('pourquoi'))
    for e in r.get('ecarts',[]): print('  ÉCART',e)
    for e in r.get('ennuis',[]): print('  ·',e)
    print('  JS',r.get('erreurs')); 
    if len(sys.argv)>2:
        for b in r.get('besoins',[]): print('   ',b['k'],b['note'],b['preuve'][:230])
        print({k:(v['touches'],v['frappes']) for k,v in r['phases'].items()}); print(r.get('catalogue')); print(r.get('rapport')); print(r.get('cahier')); print(r.get('metiersProposes'),r.get('devise'),r.get('touches'),r.get('frappes'))
