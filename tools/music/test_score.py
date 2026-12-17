"""Offline checks for the written score and performance. No downloaded instruments needed."""
import unittest

import numpy as np

import check
from check_levels import phase_peaks
import lands
import lute
import resonance
from pieces import PIECES
from score import Piece, SR


class WrittenScore(unittest.TestCase):
    def test_catalogue(self):
        names = set()
        for key, make in {**PIECES, **lands.STREAMS}.items():
            with self.subTest(key=key):
                song = make()
                self.assertNotIn(song.name, names)
                names.add(song.name)
                self.assertFalse(check.harmony_gaps(song))
                self.assertFalse(check.clashes(song)[0])
                self.assertFalse([line for line in check.ranges(song) if 'OUT OF RANGE' in line])
                self.assertEqual(song.loop, key in {'fight', 'keeper', 'boss1', 'boss2', 'boss3'})
                if song.loop:
                    self.assertFalse(song.tempo)
                    self.assertGreater(song.over, 0)
                    self.assertLess(song.over, song.bars)
                for inst, notes in song.notes.items():
                    for n in notes:
                        self.assertGreaterEqual(n['beat'], 0, inst)
                        self.assertLessEqual(n['beat'] + n['d'], song.beats * song.bars + 1e-6, inst)
        self.assertEqual(len(names), 22)
        self.assertTrue(names.isdisjoint({'Awakening of the Deep', 'Deep Terror 1'}))

    def test_glide_only_within_a_single_unbroken_voice(self):
        s = Piece('Duet', 84, 4, 3)
        s.line('choir', 0, 'D4:1 E4:1 r:1 A4:1 | G4:1 F4+Bb4:1 G4:1 G4:1')
        s.line('choir', 1, 'C3:2 D3:2', legato=False)
        turns = [(n['approach'], n['depart']) for n in s.notes['choir']]
        self.assertEqual(turns, [(0, 2), (-2, 0), (0, -2), (2, 0)] + [(0, 0)] * 6)

    def test_returning_to_a_course_stops_its_previous_note(self):
        s = Piece('Arpeggio', 60, 4, 2)
        s.hit('nylon', 0, 'E2:1 G3:1 F2:1 A3:1 | D4+G4:1 r:1 F4:1 r:1')
        rings = s.string_lengths('nylon')
        np.testing.assert_allclose([rings[i] for i in range(7)], [2, 2, 3.6, 3.6, 3.6, 2, 3.6])


class Performance(unittest.TestCase):
    def assert_stereo(self, x):
        self.assertEqual(x.shape[0], 2)
        self.assertTrue(np.isfinite(x).all())
        self.assertGreater(np.abs(x.mean(axis=0)).max(), 1e-4)
        self.assertGreater(np.abs(x[0] - x[1]).max(), 1e-4)

    def test_pluck_and_stick_attacks(self):
        for x in (lute.nail(0), lute.nail(len(lute.NAILS) - 1), resonance.stick(37.72)):
            self.assert_stereo(x)
            self.assertLess(x.shape[1], .35 * SR)
            self.assertLess(np.max(np.abs(x[:, [0, -1]])), 1e-4)

    def test_singers_have_distinct_timbres_and_repeatable_phrasing(self):
        takes = []
        for mode in ['hum', 'sus', 'solo']:
            s = Piece('Voices', 120, 4, 2)
            s.line('choir', 0, 'E4:1 D4:1 r:2', art=mode)
            note = s.notes['choir'][1]
            x, pre = s.sound('choir', 1, note)
            self.assert_stereo(x)
            self.assertGreater(pre, 0)
            self.assertGreater(x.shape[1] - pre, SR / 2)
            self.assertLess(np.abs(x[:, -1]).max(), 1e-6)
            np.testing.assert_array_equal(x, s.sound('choir', 1, note)[0])
            for prior in takes:
                self.assertFalse(np.allclose(x, prior))
            takes.append(x)

    def test_direct_phase_jump_checks_the_last_downbeat_and_both_channels(self):
        # At the second downbeat of I, its right drum coincides with III's opening.
        phases = [dict(url=k, bpm=120, beatsPerBar=2, loopStart=1, loopEnd=3) for k in 'ABC']
        audio = {k: np.zeros((2, 3 * SR), np.float32) for k in 'ABC'}
        audio['A'][1, 2 * SR + 1250] = audio['C'][1, 1250] = .78
        fades = dict(phaseIn=.02, phaseOut=.4)
        peaks = dict(phase_peaks(phases, audio, fades, .8))
        self.assertEqual(list(peaks), ['A → B', 'A → C', 'B → C'])
        loud = [(name, i) for name, bars in peaks.items() for i, peak in enumerate(bars) if peak >= -1]
        self.assertEqual(loud, [('A → C', 1)])
        quieter = dict(phase_peaks(phases, audio, fades, .4))
        self.assertAlmostEqual(peaks['A → C'][1] - quieter['A → C'][1], 20 * np.log10(2))

    def test_loop_rejoins_its_own_tail_across_worker_counts(self):
        s = Piece('Join', 120, 4, 2, over=1, hall=1.3)
        s.line('sub', 0, 'D1:4 G1:4')
        s.line('choir', 0, 'r:3 D4:1 | r:2 G4:2')
        s.beat('rattle', 0, 2, '8... .... .... ..4.')
        one, loop, _ = s.render(threads=1, finish=False)
        two, _, _ = s.render(threads=2, finish=False)
        self.assert_stereo(one)
        np.testing.assert_array_equal(one, two)
        self.assertEqual(loop, (2 * SR, 6 * SR))
        a, b = loop
        np.testing.assert_array_equal(one[:, a:a + 6000], one[:, b:b + 6000])


if __name__ == '__main__':
    unittest.main()
