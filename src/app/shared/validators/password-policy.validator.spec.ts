import { FormControl } from '@angular/forms';
import { maxPasswordUtf8Bytes, minPasswordCodePoints, passwordPolicyValidators } from './password-policy.validator';

describe('password policy validators', () => {
  it('counts Unicode code points like the backend minimum rule', () => {
    const validator = minPasswordCodePoints(15);
    expect(validator(new FormControl('abcdefghijklmno'))).toBeNull();
    expect(validator(new FormControl('😀'.repeat(15)))).toBeNull();
    expect(validator(new FormControl('😀'.repeat(14)))?.['minlength']?.actualLength).toBe(14);
  });

  it('counts UTF-8 bytes like the backend BCrypt maximum rule', () => {
    const validator = maxPasswordUtf8Bytes(72);
    expect(validator(new FormControl('a'.repeat(72)))).toBeNull();
    expect(validator(new FormControl('😀'.repeat(18)))).toBeNull();
    const tooLongResult = validator(new FormControl('😀'.repeat(19)));
    expect(tooLongResult?.['maxlength']?.actualLength).toBe(76);
  });

  it('combines both backend rules for newly set passwords', () => {
    const validators = passwordPolicyValidators();
    const control = new FormControl('😀'.repeat(15));
    expect(validators.map(validator => validator(control))).toEqual([null, null]);
  });
});
