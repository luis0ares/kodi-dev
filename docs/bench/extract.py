"""Mine Claude Code transcripts for kodi build-orchestrator runs.

Usage: python3 -I extract.py <projects-dir> [<projects-dir> ...]
Prints one JSON object per build run. The default anchors a run on a
build-orchestrator sub-agent (kodi <= 1.6); KODI_BENCH_FLAT=1 anchors it on a
/kodi-build or /kodi-autopilot (kodi.build before 1.9) invocation in the main
transcript (kodi >= 1.7).
"""
import glob, json, os, re, sys
from datetime import datetime


def ts(s):
    return datetime.fromisoformat(s.replace('Z', '+00:00'))


def read(path):
    out = []
    with open(path, errors='replace') as fh:
        for line in fh:
            try:
                out.append(json.loads(line))
            except Exception:
                pass
    return out


def usage(rows):
    seen, tot = set(), dict(inp=0, cw=0, cr=0, out=0, turns=0)
    first = last = None
    for r in rows:
        t = r.get('timestamp')
        if t:
            first = first or t
            last = t
        m = r.get('message') or {}
        if r.get('type') != 'assistant' or not isinstance(m, dict):
            continue
        mid = m.get('id')
        if mid in seen:
            continue
        seen.add(mid)
        u = m.get('usage') or {}
        tot['inp'] += u.get('input_tokens', 0)
        tot['cw'] += u.get('cache_creation_input_tokens', 0)
        tot['cr'] += u.get('cache_read_input_tokens', 0)
        tot['out'] += u.get('output_tokens', 0)
        tot['turns'] += 1
    return tot, first, last


def tool_uses(rows):
    for r in rows:
        m = r.get('message') or {}
        c = m.get('content') if isinstance(m, dict) else None
        if isinstance(c, list):
            for b in c:
                if isinstance(b, dict) and b.get('type') == 'tool_use':
                    yield r, b


def tool_results(rows):
    for r in rows:
        m = r.get('message') or {}
        c = m.get('content') if isinstance(m, dict) else None
        if isinstance(c, list):
            for b in c:
                if isinstance(b, dict) and b.get('type') == 'tool_result':
                    yield r, b


def nested_runs(proj):
    for sess in sorted(glob.glob(os.path.join(proj, '*.jsonl'))):
        sid = os.path.basename(sess)[:-6]
        sdir = os.path.join(proj, sid, 'subagents')
        if not os.path.isdir(sdir):
            continue
        agents = {}
        for meta in glob.glob(os.path.join(sdir, '*.meta.json')):
            aid = os.path.basename(meta)[: -len('.meta.json')]
            m = json.load(open(meta))
            rows = read(os.path.join(sdir, aid + '.jsonl'))
            agents[aid] = dict(meta=m, rows=rows)
        # map tool_use id -> owner ('main' or agent id)
        main_rows = read(sess)
        owner = {}
        for _, b in tool_uses(main_rows):
            owner[b['id']] = 'main'
        for aid, a in agents.items():
            for _, b in tool_uses(a['rows']):
                owner[b['id']] = aid
        for aid, a in agents.items():
            a['parent'] = owner.get(a['meta'].get('toolUseId'), '?')
        kids = {}
        for aid, a in agents.items():
            kids.setdefault(a['parent'], []).append(aid)

        def desc(aid):
            out = []
            for k in kids.get(aid, []):
                out.append(k)
                out += desc(k)
            return out

        main_results = {b.get('tool_use_id'): (r, b) for r, b in tool_results(main_rows)}
        for aid, a in agents.items():
            if a['meta'].get('agentType') != 'build-orchestrator':
                continue
            tu = a['meta'].get('toolUseId')
            prompt = ''
            for _, b in tool_uses(main_rows):
                if b['id'] == tu:
                    prompt = json.dumps(b.get('input', {}))
            keys = re.findall(r'\b[A-Z]{2,6}-\d+\b', a['meta'].get('description', '') + ' ' + prompt)
            tree = [aid] + desc(aid)
            per = {}
            first = last = None
            depth = 1
            for t in tree:
                u, f, l = usage(agents[t]['rows'])
                typ = agents[t]['meta'].get('agentType')
                depth = max(depth, agents[t]['meta'].get('spawnDepth') or 0)
                p = per.setdefault(typ, dict(spawns=0, inp=0, cw=0, cr=0, out=0, turns=0))
                p['spawns'] += 1
                for k in ('inp', 'cw', 'cr', 'out', 'turns'):
                    p[k] += u[k]
                if f and (first is None or f < first):
                    first = f
                if l and (last is None or l > last):
                    last = l
            res = main_results.get(tu)
            res_text = ''
            if res:
                c = res[1].get('content')
                res_text = json.dumps(c)[:20000]
            # orphan: a descendant still writing after the orchestrator's last row
            _, of, ol = usage(a['rows'])
            orphans = [agents[t]['meta'].get('agentType') for t in desc(aid)
                       if usage(agents[t]['rows'])[2] and usage(agents[t]['rows'])[2] > (ol or '')]
            print(json.dumps(dict(
                project=os.path.basename(proj), session=sid, orchestrator=aid,
                description=a['meta'].get('description'), keys=sorted(set(keys))[:6],
                orch_finished=a['meta'].get('finished'), first=first, last=last,
                wall_min=round((ts(last) - ts(first)).total_seconds() / 60, 1) if first and last else None,
                max_depth=depth, spawns=len(tree), per=per, orphans_after_orch=orphans,
                main_got_result=bool(res), result_head=res_text[:300],
            )))


def flat_runs(proj):
    """Flat-roster builds (1.7.0+): a /kodi-build or /kodi-autopilot (or dotted) invocation in the
    main transcript, measured until the next message the human typed. Counts the
    session's own turns plus every sub-agent it spawned in that window."""
    for sess in sorted(glob.glob(os.path.join(proj, '*.jsonl'))):
        sid = os.path.basename(sess)[:-6]
        rows = read(sess)
        sdir = os.path.join(proj, sid, 'subagents')
        metas = {}
        for meta in glob.glob(os.path.join(sdir, '*.meta.json')):
            aid = os.path.basename(meta)[: -len('.meta.json')]
            metas[aid] = (json.load(open(meta)), read(os.path.join(sdir, aid + '.jsonl')))
        starts = []
        for i, r in enumerate(rows):
            m = r.get('message') or {}
            c = m.get('content') if isinstance(m, dict) else None
            text = c if isinstance(c, str) else ''
            hit = re.search(r'<command-name>/?(kodi[.-](?:build|autopilot))</command-name>', text)
            if r.get('type') == 'user' and hit:
                starts.append((i, hit.group(1)))
        for n, (i, skill) in enumerate(starts):
            end = len(rows)
            for j in range(i + 1, len(rows)):
                m = rows[j].get('message') or {}
                c = m.get('content') if isinstance(m, dict) else None
                if rows[j].get('type') == 'user' and isinstance(c, str) and not c.startswith('<'):
                    end = j
                    break
            window = rows[i:end]
            spawned = {b['id'] for _, b in tool_uses(window) if b.get('name') in ('Agent', 'Task')}
            per = {}
            u, first, last = usage(window)
            per['session'] = dict(spawns=0, **u)
            depth = 0
            for aid, (meta, arows) in metas.items():
                if meta.get('toolUseId') not in spawned:
                    continue
                au, af, al = usage(arows)
                p = per.setdefault(meta.get('agentType'), dict(spawns=0, inp=0, cw=0, cr=0, out=0, turns=0))
                p['spawns'] += 1
                for k in ('inp', 'cw', 'cr', 'out', 'turns'):
                    p[k] += au[k]
                depth = max(depth, meta.get('spawnDepth') or 0)
                if al and al > (last or ''):
                    last = al
            print(json.dumps(dict(
                project=os.path.basename(proj), session=sid, skill=skill, first=first, last=last,
                wall_min=round((ts(last) - ts(first)).total_seconds() / 60, 1) if first and last else None,
                max_depth=depth, spawns=sum(v['spawns'] for v in per.values()), per=per,
            )))


if __name__ == '__main__':
    for proj in sys.argv[1:]:
        (flat_runs if os.environ.get('KODI_BENCH_FLAT') == '1' else nested_runs)(proj)
