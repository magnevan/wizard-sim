import { describe, expect, it } from 'vitest';
import { capClasses, capFill, regenSigns } from '../src/hud-cap';

describe('a rune key', () => {
  it('is grey until a whole rune is ready to spend', () => {
    expect(capClasses(0.99, 4, 4, 0.1)).toBe(' none feed');
    expect(capClasses(1, 4, 4, 0.1)).toBe(' part feed');
  });
  it('counts whole runes only, and shows how far the next one is', () => {
    expect(capFill(2.25, 4)).toEqual({ whole: 2, next: 0.25 });
    expect(capFill(4, 4)).toEqual({ whole: 4, next: 0 });
  });
  it('is at rest when full, also short of its size by the runes in the queue', () => {
    expect(capClasses(4, 4, 4, 0)).toBe('');
    expect(capClasses(2, 2, 4, 0)).toBe('');
  });
  it('is grey with its only rune in the queue, and has no pips in a pool of one', () => {
    expect(capClasses(0, 0, 1, 0)).toBe(' none solo');
    expect(capClasses(1, 1, 1, 0)).toBe(' solo');
  });
  it('does not feed while another rune takes all the regen', () => { expect(capClasses(2.5, 4, 4, 0)).toBe(' part'); });
  it('takes a sum of ticks a hair short of a rune as that rune', () => { expect(capFill(0.9999999999, 4).whole).toBe(1); });
  it('says where the regen goes while a queued rune is waited for', () => {
    expect(regenSigns(false, false, 0.1, 0)).toBe('');
    expect(regenSigns(true, true, 0.8, 0)).toBe(' want');
    expect(regenSigns(true, false, 0, 0)).toBe(' held');
  });
  it('marks an element the place feeds, which also fills while another one is waited for', () => {
    expect(regenSigns(false, false, 0.6, 0.5)).toBe(' rich');
    expect(regenSigns(true, false, 0.5, 0.5)).toBe(' rich');
    expect(regenSigns(false, false, 0, 0.5)).toBe(' rich');
  });
});
