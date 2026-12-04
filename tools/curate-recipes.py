#!/usr/bin/env python3
"""Turns the recipe research (each formula read in a digitised period source, with its full list
of ingredients, its uses and its page) into data/recipes.json: the game's simplified version of
each (technique, a few parts, the ailments it is written for, its price and strength), keeping
the research beside it for the recipe's card. Run once after new research:

  python3 tools/curate-recipes.py <research recipes.json>

The choices below are the game's (marked in each recipe's `game_note`); the formulas are not.
"""
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# Prices per dose in soldi (the table's, times this: tuned with the simulator).
PRICE = 1.5
METHOD = {'mix': 'mescolare', 'preserve': 'conservare', 'distil': 'distillare', 'steep': 'infondere', 'grind': 'polverizzare'}

# id: (method or None, parts override or None, ailments, bonus, price, public days, reputation, note)
GAME = {
    'teriaca': (None, None, ['veleno', 'pestilenza', 'cuore', 'stomaco', 'colica'], 3, 40, 3, 30, ''),
    'mitridato': (None, [['cannella', 5], ['mirra', 2], ['zafferano', 2], ['zenzero', 2], ['incenso', 2], ['nardo', 2], ['scordio', 1], ['genziana', 1], ['dittamo', 1], ['oppio', 1], ['miele', 30]], ['veleno', 'pestilenza', 'stomaco', 'catarro'], 2.5, 30, 2, 25, 'Three more of its simples kept (scordium, gentian, dittany), its antidotes.'),
    'teriaca_diatessaron': (None, None, ['veleno', 'stomaco', 'catarro'], 1.6, 8, 0, 0, ''),
    'alkermes': (None, [['chermes', 4], ['acqua_rose', 6], ['zucchero', 7], ['cannella', 1], ['legno_aloe', 1], ['perle', 1], ['oro', 1], ['ambra', 1]],
                 ['cuore', 'malinconia'], 1.5, 25, 0, 15, 'One more part of sugar than the proportion read, so that the sugar binds it (the game asks for 30%).'),
    'giacinto': (None, None, ['cuore', 'pestilenza'], 1.5, 25, 0, 15, ''),
    'diacattolicon': (None, None, ['stitichezza', 'terzana', 'quartana'], 1.3, 6, 0, 0, ''),
    'hiera_picra': (None, None, ['stomaco', 'stitichezza'], 1.3, 5, 0, 0, ''),
    'elettuario_rosato': (None, [['rosa', 16], ['zucchero', 9], ['manna', 2], ['scamonea', 1], ['zafferano', 1]],
                          ['terzana', 'stitichezza'], 1.3, 6, 0, 0, 'More sugar than read, for the game\'s 30% of honey or sugar.'),
    'requies': (None, None, ['vigilie', 'dolor_capo', 'mal_denti'], 1.4, 10, 0, 10, ''),
    'filonio': (None, None, ['colica', 'mal_denti', 'vigilie'], 1.4, 10, 0, 10, ''),
    'hamech': (None, None, ['quartana'], 1.3, 8, 0, 0, ''),
    'benedetta': (None, None, ['gotta', 'stitichezza'], 1.3, 6, 0, 0, ''),
    'aurea_alessandrina': (None, None, ['catarro', 'dolor_capo', 'colica'], 1.4, 12, 0, 10, ''),
    'elettuario_gemme': (None, None, ['cuore', 'malinconia'], 1.5, 30, 0, 25, ''),
    'trifera_magna': (None, None, ['colica', 'stomaco'], 1.4, 12, 0, 10, ''),
    'diambra': (None, None, ['stomaco'], 1.3, 12, 0, 10, ''),
    'diarrodon': (None, None, ['terzana', 'cuore'], 1.3, 8, 0, 0, ''),
    'cotognata': (None, None, ['flusso'], 1.2, 3, 0, 0, ''),
    'pillole_auree': ('polverizzare', None, ['stitichezza'], 1.3, 5, 0, 0,
                      'Made in the game as a powder: the pill mass, bound with a syrup or juice, is left out.'),
    'pillole_cocchie': ('polverizzare', None, ['stitichezza'], 1.3, 5, 0, 0,
                        'Made in the game as a powder: the pill mass is left out.'),
    'diacodion': (None, None, ['vigilie'], 1.3, 5, 0, 0, ''),
    'sciroppo_violato': (None, None, ['tosse', 'terzana'], 1.2, 3, 0, 0, ''),
    'sciroppo_rosato': (None, None, ['flusso', 'terzana'], 1.2, 3, 0, 0, ''),
    'sciroppo_cicoria': (None, None, ['terzana', 'renella'], 1.2, 4, 0, 0, ''),
    'ossisaccaro': (None, None, ['terzana', 'flusso'], 1.2, 3, 0, 0, ''),
    'ossimele': (None, None, [], 1.2, 2, 0, 0, ''),
    'ossimele_scillitico': (None, [['scilla', 1], ['miele', 3], ['aceto', 2]], ['catarro'], 1.3, 3, 0, 0,
                            'With squill, which the game sells at the Venetian merchants.'),
    'mele_rosato': (None, None, ['flusso'], 1.2, 2, 0, 0, ''),
    'conserva_rose': (None, None, ['cuore', 'flusso'], 1.2, 3, 0, 0, ''),
    'conserva_viole': (None, None, ['tosse', 'terzana'], 1.2, 3, 0, 0, ''),
    'lohoch_sano': (None, None, ['catarro'], 1.3, 4, 0, 0, ''),
    'diamoron': (None, [['gelso', 2], ['miele', 1]], ['tosse'], 1.2, 3, 0, 0, 'With mulberries, the formula\'s base, which the research could not map at first.'),
    'diacarion': (None, [['noce', 3], ['miele', 2]], [], 1.2, 3, 0, 0, 'More honey than read, for the game\'s 40% of honey or sugar.'),
    'unguento_rosato': ('unguento', [['sugna', 4], ['rosa', 3]], ['dolor_capo'], 1.2, 3, 0, 0,
                        'Lard and roses, as the formula has them.'),
    'populeon': ('unguento', [['pioppo', 2], ['sugna', 4], ['giusquiamo', 1], ['solatro', 1], ['papavero', 1], ['viola', 1]],
                 ['dolor_capo', 'vigilie', 'rogna'], 1.2, 4, 0, 0, 'Poplar buds and lard, with a few of its cooling (and poisonous) leaves.'),
    'egiziaco': ('unguento', None, ['ferite'], 1.3, 4, 0, 0, ''),
    'diachylon': ('unguento', None, ['ferite', 'gotta'], 1.3, 4, 0, 0, ''),
    'olio_iperico': ('unguento', None, ['ferite'], 1.3, 4, 0, 0, 'Oils are made in the game with ointments and plasters.'),
    'olio_rosato': ('unguento', None, ['dolor_capo'], 1.2, 3, 0, 0, 'Oils are made in the game with ointments and plasters.'),
    'olio_violato': ('unguento', None, ['dolor_capo'], 1.2, 3, 0, 0, 'Oils are made in the game with ointments and plasters.'),
    'trocisci_vipera': ('polverizzare', None, ['veleno'], 1.5, 10, 0, 15, 'Made in the game as a powder; the troches\' bread and dill are left out.'),
    'diascordio': (None, [['scordio', 3], ['bolo', 3], ['dittamo', 1], ['tormentilla', 1], ['bistorta', 1], ['cannella', 1], ['oppio', 1], ['genziana', 1], ['miele', 20]],
                   ['flusso', 'pestilenza'], 2, 15, 0, 15, 'With scordium, the plant it is named after.'),
    'acqua_vite': (None, None, ['cuore'], 1.2, 4, 0, 0, ''),
    'quinta_essenza': (None, None, ['cuore', 'stomaco', 'malinconia'], 1.5, 12, 0, 20, ''),
    'acqua_cannella': (None, None, ['cuore', 'stomaco'], 1.3, 6, 0, 0, ''),
    'acqua_assenzio': (None, None, ['stomaco', 'vermi'], 1.2, 4, 0, 0, ''),
    'acqua_piantaggine': (None, None, ['flusso'], 1.2, 3, 0, 0, ''),
    'acqua_betonica': (None, None, ['catarro'], 1.2, 4, 0, 0, ''),
    'aceto_rosato': (None, None, ['dolor_capo'], 1.2, 2, 0, 0, ''),
}
DROP = {'diaprunis': 'its prunes are not among the game\'s simples', 'diafenicon': 'its dates are not among the game\'s simples'}


def main(src):
    research = json.load(open(src, encoding='utf-8'))
    out = []
    for r in research:
        if r['id'] in DROP:
            continue
        method, parts, cures, bonus, price, public, rep, note = GAME[r['id']]
        g = r['game']
        src = dict(r['source'])
        if 'Wecker' in (src.get('author') or '') + src['title'] and src.get('year') == 1574:
            # The scanned copy's dedication is by Wecker's widow: the printing is after 1586 (the
            # Antidotarium speciale first appeared in 1574). Cite the copy read, not the first edition.
            src['year'] = 1588
            src['page'] = f"{src.get('page', '')} (a printing after 1586, probably 1588; first edition 1574)"
        r = {**r, 'source': src}
        out.append({
            'id': r['id'], 'la': r['la'], 'it': r['it'], 'en': r['en'],
            'method': method or METHOD[g['technique']],
            'parts': parts or g['parts'],
            'for': cures, 'bonus': bonus, 'price': round(price * PRICE), 'public': public or None,
            'reputation': rep or None,
            'source': r['source'], 'other_sources': r.get('other_sources', []),
            'original_ingredients': r.get('original_ingredients', []),
            'simplified': g.get('simplified', ''), 'game_note': note,
            'uses': r.get('uses', {}), 'toxic': r.get('toxic', []),
            'verified': r.get('verified', ''), 'notes': r.get('notes', ''),
            'form': g.get('form', ''),
        })
    doc = {
        'about': 'Historic recipes for Spezieria: each a real formula read in a digitised period source '
                 '(title, year, page, link), simplified for play. Compiled for the game; CC0.',
        'dropped': DROP,
        'recipes': out,
    }
    with open(os.path.join(ROOT, 'data', 'recipes.json'), 'w', encoding='utf-8') as f:
        json.dump(doc, f, ensure_ascii=False, indent=1)
    print(len(out), 'recipes')


if __name__ == '__main__':
    main(sys.argv[1])
