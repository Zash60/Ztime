// Test-environment polyfills for @material/web's form-associated behaviors.
// happy-dom does not implement ElementInternals/attachInternals, so the REAL
// components would fail to upgrade and the glue recipes could not be tested.
// This is a deliberate, minimal shim — the components under test stay real;
// only the missing platform API is faked.
if (typeof HTMLElement !== 'undefined' && typeof HTMLElement.prototype.attachInternals !== 'function') {
  const makeInternals = (): ElementInternals =>
    ({
      form: null,
      shadowRoot: null,
      states: { has() { return false }, add() {}, delete() {}, clear() {}, forEach() {} },
      validity: {
        badInput: false, customError: false, patternMismatch: false,
        rangeOverflow: false, rangeUnderflow: false, stepMismatch: false,
        tooLong: false, tooShort: false, typeMismatch: false,
        valueMissing: false, valid: true,
      },
      validationMessage: '',
      willValidate: true,
      setFormValue() { /* no form integration under test */ },
      setValidity() { /* no constraint validation under test */ },
      checkValidity() { return true },
      reportValidity() { return true },
    }) as unknown as ElementInternals
  HTMLElement.prototype.attachInternals = function attachInternals(): ElementInternals {
    return makeInternals()
  }
}