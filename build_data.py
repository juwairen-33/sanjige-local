# -*- coding: utf-8 -*-
"""把两个语料库的 entries.jsonl 合并打包成本地三纪阁的 data/all.json"""
import json, collections, os

BASE = os.path.dirname(os.path.abspath(__file__))
RENJI = os.path.join(BASE, '..', 'nihai-renji-corpus', 'data', 'entries.jsonl')
TIANJI = os.path.join(BASE, '..', 'nihai-tianji-corpus', 'data', 'entries.jsonl')

RENJI_BOOKS = {
    '01-shanghan': ('伤寒论', '伤'),
    '02-jinkui':   ('金匮要略', '匮'),
    '03-bencao':   ('神农本草经', '本'),
    '04-neijing':  ('黄帝内经', '内'),
    '05-zhongjing': ('仲景心法', '心'),
    '06-zhenjiu':  ('针灸大成', '针'),
}
TIANJI_BOOKS = {
    '01-stars':      ('主星', '星'),
    '02-palaces':    ('十二宫', '宫'),
    '03-patterns':   ('格局', '格'),
    '04-sihua':      ('四化', '化'),
    '05-illness':    ('疾厄', '疾'),
    '07-methodology': ('方法论', '方'),
    '08-yili':       ('易理总纲', '易'),
    '09-hexagrams':  ('六十四卦', '卦'),
    '10-divination': ('占断', '占'),
    '11-fengshui':   ('堪舆', '堪'),
    '12-tieban':     ('铁板神数', '铁'),
}

def load(path):
    out = []
    with open(path, encoding='utf-8') as f:
        for line in f:
            e = json.loads(line)
            out.append({
                'b': e['book'], 'h2': e.get('h2', ''), 'h3': e.get('h3', ''),
                'q': e['quote'], 'bv': e['bvid'],
                'e': e.get('ep'), 'p': e.get('part'), 's': e.get('section'),
                't': e['t_hms'],
            })
    return out

def book_meta(entries, names):
    metas = []
    by_book = collections.defaultdict(list)
    for e in entries:
        by_book[e['b']].append(e)
    for bid, es in by_book.items():
        name, short = names[bid]
        units = len({(e['e'] if e['e'] is not None else e['p']) for e in es})
        metas.append({'id': bid, 'name': name, 'short': short,
                      'count': len(es), 'units': units})
    metas.sort(key=lambda m: m['id'])
    return metas

renji = load(RENJI)
tianji = load(TIANJI)
data = {
    'renji': {'entries': renji, 'books': book_meta(renji, RENJI_BOOKS)},
    'tianji': {'entries': tianji, 'books': book_meta(tianji, TIANJI_BOOKS)},
}
os.makedirs(os.path.join(BASE, 'data'), exist_ok=True)
out = os.path.join(BASE, 'data', 'all.json')
with open(out, 'w', encoding='utf-8') as f:
    json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
print('renji:', len(renji), 'tianji:', len(tianji), '->', out,
      '%.1f MB' % (os.path.getsize(out) / 1048576))
