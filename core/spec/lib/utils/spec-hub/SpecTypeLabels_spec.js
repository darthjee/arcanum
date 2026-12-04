import SpecTypeLabels from '../../../../lib/utils/spec-hub/SpecTypeLabels.js';

const TABLE = [
  ['generation', 'Spec Generation', '055961'],
  ['enhancement', 'Spec Enhancement', '0e7c86'],
  ['implementation_split', 'Spec Split', '1a9aa6'],
  ['implementation', 'Spec Implementation', '5fc4cf'],
  ['fold', 'Spec Fold', 'a5e3e9'],
];

describe('SpecTypeLabels', () => {
  describe('TYPES', () => {
    it('holds the exact table, in order', () => {
      expect(SpecTypeLabels.TYPES.map((e) => [e.type, e.name, e.color])).toEqual(TABLE);
    });

    it('is frozen, entries included', () => {
      expect(Object.isFrozen(SpecTypeLabels.TYPES)).toBe(true);
      expect(SpecTypeLabels.TYPES.every((e) => Object.isFrozen(e))).toBe(true);
    });
  });

  describe('.labelFor', () => {
    TABLE.forEach(([type, name]) => {
      it(`returns "${name}" for ${type}`, () => {
        expect(SpecTypeLabels.labelFor(type)).toBe(name);
      });
    });

    it('throws on an unknown type key', () => {
      expect(() => SpecTypeLabels.labelFor('bogus')).toThrowError(/bogus/);
    });
  });

  describe('.colorFor', () => {
    TABLE.forEach(([type, , color]) => {
      it(`returns ${color} for ${type}`, () => {
        expect(SpecTypeLabels.colorFor(type)).toBe(color);
      });
    });

    it('throws on an unknown type key', () => {
      expect(() => SpecTypeLabels.colorFor('bogus')).toThrowError(/bogus/);
    });
  });

  describe('.isTypeLabel', () => {
    it('is true for the exact name', () => {
      expect(SpecTypeLabels.isTypeLabel('Spec Fold')).toBe(true);
    });

    it('ignores case', () => {
      expect(SpecTypeLabels.isTypeLabel('spec split')).toBe(true);
      expect(SpecTypeLabels.isTypeLabel('SPEC GENERATION')).toBe(true);
    });

    it('ignores surrounding whitespace', () => {
      expect(SpecTypeLabels.isTypeLabel('  Spec Enhancement \n')).toBe(true);
    });

    it('is false for non-type labels', () => {
      expect(SpecTypeLabels.isTypeLabel('Split')).toBe(false);
      expect(SpecTypeLabels.isTypeLabel('enhancement')).toBe(false);
      expect(SpecTypeLabels.isTypeLabel('Epic')).toBe(false);
    });

    it('is false for a non-string', () => {
      expect(SpecTypeLabels.isTypeLabel(undefined)).toBe(false);
      expect(SpecTypeLabels.isTypeLabel(null)).toBe(false);
      expect(SpecTypeLabels.isTypeLabel(42)).toBe(false);
    });
  });

  describe('.typesOf', () => {
    it('returns the type keys of mixed labels, in table order', () => {
      expect(SpecTypeLabels.typesOf(['Epic', 'Spec Fold', 'bug', 'Spec Generation']))
        .toEqual(['generation', 'fold']);
    });

    it('holds no duplicates', () => {
      expect(SpecTypeLabels.typesOf(['Spec Fold', 'Spec Fold', 'spec fold'])).toEqual(['fold']);
    });

    it('ignores casing and whitespace', () => {
      expect(SpecTypeLabels.typesOf([' spec split ', 'SPEC IMPLEMENTATION']))
        .toEqual(['implementation_split', 'implementation']);
    });

    it('returns an empty array when there are none', () => {
      expect(SpecTypeLabels.typesOf(['Epic', 'Split'])).toEqual([]);
    });

    it('returns an empty array for an empty or non-array input', () => {
      expect(SpecTypeLabels.typesOf([])).toEqual([]);
      expect(SpecTypeLabels.typesOf(undefined)).toEqual([]);
    });
  });
});
