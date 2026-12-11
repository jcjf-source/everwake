#!/usr/bin/env python3
"""
Give the bundled Crimson Text files tabular figures.

Crimson Text's digits are lining but proportional (its "1" is narrow, and in Bold no two digits are one
width), and the files have no `tnum` feature, so `font-variant-numeric: tabular-nums` did nothing on a
number set in the display face: a count changing to or from 1 moved its neighbours.

This adds ten glyphs, `zero.tnum` … `nine.tnum`: each digit's own outline, centred in one advance width
(the face's widest digit), and a GSUB `tnum` feature that swaps them in, for every script and language in
the file. Nothing else changes: the default digits are as they were, so running text is not respaced.

Run from the repository root, once per change to the source files (it refuses a file that has `tnum`):

    python3 tools/fonts/add-tnum.py assets/fonts/CrimsonText-*.woff

Needs fontTools (pip install fonttools). The licence (assets/fonts/OFL-CrimsonText.txt) allows modified
versions and names no Reserved Font Name.
"""
import copy
import sys

from fontTools.ttLib import TTFont
from fontTools.ttLib.tables import otTables
from fontTools.otlLib.builder import buildLookup, buildSingleSubstSubtable

DIGITS = '0123456789'


def add_tnum(path):
    font = TTFont(path)
    gsub = font['GSUB'].table
    if any(r.FeatureTag == 'tnum' for r in gsub.FeatureList.FeatureRecord):
        print(f'{path}: already has tnum, left alone')
        return
    cmap, glyf, hmtx = font.getBestCmap(), font['glyf'], font['hmtx']
    digits = [cmap[ord(c)] for c in DIGITS]
    width = max(hmtx[g][0] for g in digits)
    order = font.getGlyphOrder()
    mapping = {}
    for g in digits:
        new = f'{g}.tnum'
        adv, lsb = hmtx[g]
        dx = (width - adv) // 2
        glyph = copy.deepcopy(glyf[g])
        if glyph.isComposite():
            for comp in glyph.components:
                comp.x += dx
        elif glyph.numberOfContours > 0:
            glyph.coordinates.translate((dx, 0))
        glyf[new] = glyph
        glyph.recalcBounds(glyf)
        hmtx[new] = (width, lsb + dx)
        if new not in order:  # (glyf adds a new name to the order it shares with the font)
            order.append(new)
        mapping[g] = new
    font.setGlyphOrder(order)
    glyf.glyphOrder = order
    if 'GDEF' in font and font['GDEF'].table.GlyphClassDef:
        for new in mapping.values():
            font['GDEF'].table.GlyphClassDef.classDefs[new] = 1  # a base glyph, as the digit it copies

    lookup = buildLookup([buildSingleSubstSubtable(mapping)])
    gsub.LookupList.Lookup.append(lookup)
    gsub.LookupList.LookupCount = len(gsub.LookupList.Lookup)
    record = otTables.FeatureRecord()
    record.FeatureTag = 'tnum'
    record.Feature = otTables.Feature()
    record.Feature.FeatureParams = None
    record.Feature.LookupListIndex = [len(gsub.LookupList.Lookup) - 1]
    record.Feature.LookupCount = 1
    # Appended, not sorted in: the scripts refer to features by index, and an append moves none of them.
    gsub.FeatureList.FeatureRecord.append(record)
    gsub.FeatureList.FeatureCount = len(gsub.FeatureList.FeatureRecord)
    index = gsub.FeatureList.FeatureCount - 1
    for script in gsub.ScriptList.ScriptRecord:
        systems = [script.Script.DefaultLangSys] + [r.LangSys for r in script.Script.LangSysRecord]
        for langsys in systems:
            if langsys is not None:
                langsys.FeatureIndex.append(index)
                langsys.FeatureCount = len(langsys.FeatureIndex)

    font.flavor = 'woff'
    font.save(path)
    print(f'{path}: tabular figures at {width} units')


if __name__ == '__main__':
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    for p in sys.argv[1:]:
        add_tnum(p)
