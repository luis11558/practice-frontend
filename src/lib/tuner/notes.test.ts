import { describe, expect, it } from 'vitest'
import {
  centsBetween,
  chromaticReading,
  clampA4,
  formatCents,
  frequencyToMidi,
  midiToFrequency,
  needleAngle,
  nearestString,
  noteLabel,
  noteName,
  octaveOf,
  parseNote,
  parseNoteList,
  readingAgainst,
  tuneState,
} from './notes'

describe('frequency <-> midi with A4', () => {
  it('A4 = 440 is MIDI 69 and the octave doubles the frequency', () => {
    expect(midiToFrequency(69)).toBe(440)
    expect(midiToFrequency(81)).toBeCloseTo(880, 9)
    expect(midiToFrequency(60)).toBeCloseTo(261.6256, 3)
    expect(frequencyToMidi(440)).toBeCloseTo(69, 9)
  })

  it('follows a custom A4', () => {
    expect(midiToFrequency(69, 442)).toBe(442)
    expect(frequencyToMidi(415, 415)).toBeCloseTo(69, 9)
    expect(chromaticReading(442, 442).cents).toBeCloseTo(0, 6)
    // 440 Hz against an A4 of 442 is ~ -7.85 cents
    expect(chromaticReading(440, 442).cents).toBeCloseTo(-7.85, 1)
  })

  it('clamps A4 to 415..466', () => {
    expect(clampA4(400)).toBe(415)
    expect(clampA4(480)).toBe(466)
    expect(clampA4(Number.NaN)).toBe(440)
  })
})

describe('chromaticReading', () => {
  it('names the nearest semitone and the signed cents', () => {
    const sharp = chromaticReading(440 * 2 ** (14 / 1200))
    expect(sharp.midi).toBe(69)
    expect(sharp.cents).toBeCloseTo(14, 6)
    const flat = chromaticReading(440 * 2 ** (-30 / 1200))
    expect(flat.midi).toBe(69)
    expect(flat.cents).toBeCloseTo(-30, 6)
  })
  it('crosses to the next note past 50 cents', () => {
    expect(chromaticReading(440 * 2 ** (60 / 1200)).midi).toBe(70)
    expect(chromaticReading(440 * 2 ** (60 / 1200)).cents).toBeCloseTo(-40, 6)
  })
})

describe('names and octaves', () => {
  it('English and Latin naming, octave from MIDI', () => {
    expect(noteLabel(69, 'english')).toBe('A4')
    expect(noteLabel(69, 'latin')).toBe('La4')
    expect(noteLabel(60, 'latin')).toBe('Do4')
    expect(noteLabel(61, 'english')).toBe('C♯4')
    expect(noteLabel(28, 'english')).toBe('E1')
    expect(noteLabel(36, 'latin')).toBe('Do2')
    expect(noteName(70, 'latin')).toBe('La♯')
    expect(octaveOf(59)).toBe(3)
    expect(octaveOf(12)).toBe(0)
  })
})

describe('guided mode', () => {
  const violin = [55, 62, 69, 76]
  it('nearest string by cents (not Hz)', () => {
    expect(nearestString(196, violin)).toBe(0)
    expect(nearestString(300, violin)).toBe(1) // D4 = 293.66
    expect(nearestString(660, violin)).toBe(3)
    expect(nearestString(1, [])).toBe(-1)
  })
  it('reads cents against a fixed target, even beyond a semitone', () => {
    const reading = readingAgainst(664.6, 76)
    expect(reading.targetHz).toBeCloseTo(659.255, 2)
    expect(reading.cents).toBeCloseTo(14, 0)
    expect(readingAgainst(440, 76).cents).toBeCloseTo(-700, 6)
  })
})

describe('tuneState and formatting', () => {
  it('in tune within ±5 cents, else flat/sharp', () => {
    expect(tuneState(0)).toBe('in-tune')
    expect(tuneState(5)).toBe('in-tune')
    expect(tuneState(-5)).toBe('in-tune')
    expect(tuneState(5.1)).toBe('sharp')
    expect(tuneState(-5.1)).toBe('flat')
    expect(tuneState(-45)).toBe('flat')
  })
  it('formats signed cents', () => {
    expect(formatCents(14.4)).toBe('+14')
    expect(formatCents(-2.6)).toBe('-3')
    expect(formatCents(0.2)).toBe('0')
    expect(formatCents(-0.2)).toBe('0')
  })
  it('centsBetween is 1200 per octave', () => {
    expect(centsBetween(880, 440)).toBeCloseTo(1200, 9)
  })
})

describe('needleAngle', () => {
  it('maps ±50 cents to ±60 degrees and clamps beyond the arc', () => {
    expect(needleAngle(0)).toBe(0)
    expect(needleAngle(50)).toBe(60)
    expect(needleAngle(-25)).toBe(-30)
    expect(needleAngle(400)).toBe(60)
    expect(needleAngle(-400)).toBe(-60)
  })
})

describe('parseNote / parseNoteList (custom tunings)', () => {
  it('reads English and Latin names, sharps and flats', () => {
    expect(parseNote('A4')).toBe(69)
    expect(parseNote('a4')).toBe(69)
    expect(parseNote('La4')).toBe(69)
    expect(parseNote('Sol3')).toBe(55)
    expect(parseNote('D2')).toBe(38)
    expect(parseNote('F#3')).toBe(54)
    expect(parseNote('F♯3')).toBe(54)
    expect(parseNote('Sib3')).toBe(58)
    expect(parseNote('Bb3')).toBe(58)
    expect(parseNote('B3')).toBe(59)
    expect(parseNote('Do-1')).toBe(0)
  })
  it('rejects anything else', () => {
    for (const bad of ['', 'H4', 'A', '4', 'A44', 'Xa4', 'Do', 'G9#', 'G#9', 'Dob-1']) expect(parseNote(bad)).toBeNull()
  })
  it('reads lists with spaces/commas and bounds the count', () => {
    expect(parseNoteList('D2 A2 D3, G3  B3;E4')).toEqual([38, 45, 50, 55, 59, 64])
    expect(parseNoteList('')).toBeNull()
    expect(parseNoteList('D2 nope')).toBeNull()
    expect(parseNoteList(Array(13).fill('A4').join(' '))).toBeNull()
    expect(parseNoteList(Array(12).fill('A4').join(' '))).toHaveLength(12)
  })
})
