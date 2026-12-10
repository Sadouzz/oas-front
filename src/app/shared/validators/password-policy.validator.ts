import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

/** Mirrors PasswordPolicy on the backend: Unicode code points and UTF-8 bytes. */
export function passwordPolicyValidators(): ValidatorFn[] {
  return [minPasswordCodePoints(15), maxPasswordUtf8Bytes(72)];
}

export function minPasswordCodePoints(minimum: number): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const value = control.value;
    if (typeof value !== 'string' || value.length === 0) return null;
    const actualLength = Array.from(value).length;
    return actualLength < minimum
      ? { minlength: { requiredLength: minimum, actualLength } }
      : null;
  };
}

export function maxPasswordUtf8Bytes(maximum: number): ValidatorFn {
  const encoder = new TextEncoder();
  return (control: AbstractControl): ValidationErrors | null => {
    const value = control.value;
    if (typeof value !== 'string' || value.length === 0) return null;
    const actualLength = encoder.encode(value).length;
    return actualLength > maximum
      ? { maxlength: { requiredLength: maximum, actualLength } }
      : null;
  };
}
