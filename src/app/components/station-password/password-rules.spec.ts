import { PASSWORD_ALPHABET, generateStationPassword, isValidStationPassword } from './password-rules';

describe('isValidStationPassword', () => {
  it.each([
    ['x'.repeat(15), false],
    ['x'.repeat(16), true],
    ['x'.repeat(20), true],
    ['x'.repeat(21), false],
    ['0123456789abcdefABCD', false],
    ['0123456789abcdefABCG', true],
    ['password-with-dash1', false],
    ['password with space', false],
    ['contraseñacontraseña', false],
    ['xxxxxxxxxxxxxxxx\n', false],
    ['', false],
  ])('%j -> %s', (password, valid) => {
    expect(isValidStationPassword(password)).toBe(valid);
  });
});

describe('generateStationPassword', () => {
  afterEach(() => vi.restoreAllMocks());

  it('follows the rules on every run and does not repeat', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 5000; i++) {
      const password = generateStationPassword();
      if (!isValidStationPassword(password) || !/^[^0O1lI]{20}$/.test(password) || !/[2-9]/.test(password)) {
        throw new Error('generated password breaks the rules');
      }
      seen.add(password);
    }
    expect(seen.size).toBe(5000);
  });

  it('drops the bytes that would skew the distribution', () => {
    // 228 = 4 * 57 is the first byte past the last full multiple.
    const bytes = [228, 255, ...Array.from({ length: 19 }, () => 6), 56];
    let next = 0;
    vi.spyOn(crypto, 'getRandomValues').mockImplementation(array => {
      const target = array as unknown as Uint8Array;
      for (let i = 0; i < target.length; i++) target[i] = bytes[next++ % bytes.length];
      return array;
    });
    expect(PASSWORD_ALPHABET.length).toBe(57);
    expect(generateStationPassword()).toBe('G'.repeat(19) + '9');
  });
});
