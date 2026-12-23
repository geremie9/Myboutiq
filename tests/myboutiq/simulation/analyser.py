# Lit le .jsonl de lancer.mjs et en tire les quatre notes du diagnostic.
#   python3 analyser.py tout.jsonl [sortie.json]
import json, sys, collections as C, re, statistics as st
L = [json.loads(l) for l in open(sys.argv[1])]
bon = [r for r in L if r.get('phases')]
med = lambda x: st.median(x) if x else None
print(len(L), 'commerçants,', len(bon), 'journées jouées,', len({r['m'] for r in bon}), 'métiers')
# ── Qualité du résultat : chaque geste réussi, chaque chiffre égal au cahier ──
ph = C.OrderedDict()
for r in bon:
    for k, v in r['phases'].items():
        a = ph.setdefault(k, dict(n=0, ok=0, t=[], f=[], ko=[])); a['n'] += 1; a['ok'] += bool(v.get('ok')); a['t'].append(v.get('touches', 0)); a['f'].append(v.get('frappes', 0))
        if not v.get('ok'): a['ko'].append(f"{r['m']}·{r['prof']}")
print('\nGESTES'); 
for k, a in ph.items(): print(f"  {a['ok']:3}/{a['n']:3} {k:32} touches {med(a['t'])} frappes {med(a['f'])}", a['ko'][:6])
tot, ok = sum(a['n'] for a in ph.values()), sum(a['ok'] for a in ph.values())
ec = [(r['m'], r['prof'], e) for r in bon for e in r['ecarts']]
print(f'  total {ok}/{tot} = {100*ok/tot:.1f} %  · journées avec écart de chiffre : {len({(a,b) for a,b,_ in ec})}  · erreurs JS : {sum(len(r["erreurs"]) for r in bon)}')
for e in ec[:20]: print('   ', e)
print('  casse vue dans le rapport :', C.Counter(str(r.get('perteVue')) for r in bon))
# ── Simplicité ──
print('\nPAR PROFIL'); 
for p in range(4):
    R = [r for r in bon if r['prof'] == p]
    if R: print('  ', p, len(R), 'touches', med([r['touches'] for r in R if 'touches' in r]), 'frappes', med([r['frappes'] for r in R if 'frappes' in r]), 'métier proposé', sum(bool(r.get('metierTrouve')) for r in R))
ecr = C.OrderedDict()
for r in bon:
    for k, e in r['ecrans'].items(): ecr.setdefault((k, r['vw']), []).append(e)
print('ÉCRANS (médianes) : petits boutons · textes < 11 px · coupés · mots')
for (k, vw), E in ecr.items():
    if vw in (320, 360): print(f"  {k:16}{vw} act {med([e['act'] for e in E]):>4} petits {med([e['petits'] for e in E]):>4} fins {med([e['fins'] for e in E]):>4} coupés {med([len(e['coupes']) for e in E]):>3} hors {med([e['hors'] for e in E])} mots {med([e['mots'] for e in E])}")
print('ENNUIS', C.Counter(re.sub(r'(·|:) [^«»·:]*( :|$)', r'\1…\2', e) for r in bon for e in r['ennuis']).most_common(25))
# ── Catalogue ──
cat = C.Counter(); u = {}
for r in bon:
    for a in r.get('arts') or []: u[(r['m'], a['nm'])] = a
print('\nCATALOGUE', C.Counter(a.get('src') for a in u.values()), 'photo', sum(bool(a.get('img')) for a in u.values()), '/', len(u), 'rayons', C.Counter(a.get('cat') for a in u.values()).most_common(8))
# ── Adaptabilité : besoins pondérés (3 vital, 2 utile, 1 confort) ──
V = {'direct': 1, 'detour': .5, 'non': 0}; met = {}; bes = C.defaultdict(lambda: dict(note=C.Counter(), pv='', m=set(), poids=0))
for r in bon:
    n = d = 0
    for i, b in enumerate(r.get('besoins') or []):
        w = 3 if i < 2 else 2 if i < 4 else 1; v = V.get(b['note'])
        B = bes[b['k']]; B['note'][b['note']] += 1; B['pv'] = b['preuve']; B['m'].add(r['m'])
        if r['prof'] == 0: B['poids'] += w
        if v is None: continue
        n += w * v; d += w
    met.setdefault(r['m'], dict(nm=r['nm'], fam=r['fam'], x=bool(r.get('metierTrouve')), s=[]))['s'].append(100 * n / d if d else 0)
for m in met.values(): m['s'] = round(st.mean(m['s']))
print('\nMÉTIERS'); [print(f"  {m['s']:3} {'★' if m['x'] else ' '} {m['nm']} ({m['fam']})") for m in sorted(met.values(), key=lambda m: -m['s'])]
print('  moyenne', round(st.mean(m['s'] for m in met.values()), 1))
print('\nBESOINS'); [print(f"  {b['poids']:3} {len(b['m']):2} métiers {dict(b['note'])} {k} — {b['pv'][:150]}") for k, b in sorted(bes.items(), key=lambda x: (-x[1]['note'].get('non', 0), -x[1]['poids']))]
if len(sys.argv) > 2: json.dump(dict(n=len(bon), gestes={k: dict(n=a['n'], ok=a['ok'], t=med(a['t']), f=med(a['f'])) for k, a in ph.items()}, met=met, bes={k: dict(note=b['note'].most_common(1)[0][0], pv=b['pv'], m=len(b['m']), poids=b['poids']) for k, b in bes.items()}, ecarts=len({(a, b) for a, b, _ in ec})), open(sys.argv[2], 'w'), ensure_ascii=False)
