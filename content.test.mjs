import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
class Input {
  constructor(name, type = 'text', value = '') { Object.assign(this, { name, type, stored: value, tagName: 'INPUT', labels: [], autocomplete: '' }); }
  get value() { return this.stored; }
  set value(value) { this.stored = value; }
  getClientRects() { return [1]; }
  getAttribute() { return null; }
  closest() { return null; }
  dispatchEvent() {}
}
const inputs = [new Input('username'), new Input('email', 'email'), new Input('password', 'password'), new Input('verify_password', 'password'), new Input('captcha'), new Input('otp'), new Input('consent', 'checkbox'), new Input('city', 'text', 'Existing')];
const context = { window: {}, document: { querySelectorAll: selector => selector === '*' ? [] : inputs }, HTMLInputElement: Input, Event: class {} };
vm.runInNewContext(readFileSync('content.js', 'utf8'), context);
const data = { profile: { username: 'tester', email: 'test@example.com', password: ' secret ', 'address-level2': 'Delhi' }, custom: [['captcha', 'skip'], ['otp', 'skip']], overwrite: false };
assert.equal(context.window.smartFormFill(data), 4);
assert.deepEqual(inputs.map(input => input.value), ['tester', 'test@example.com', ' secret ', ' secret ', '', '', '', 'Existing']);
data.profile['confirm-password'] = 'other';
data.overwrite = true;
assert.equal(context.window.smartFormFill(data), 5);
assert.equal(inputs[3].value, 'other');
assert.equal(inputs[7].value, 'Delhi');
console.log('Registration fill checks passed');

// Older registration templates use prefixed names and unassociated labels.
inputs.splice(0, inputs.length, new Input('reg_username'), new Input('reg_email'), new Input('register[email]'), new Input('unknown', 'email'), new Input('unknown'));
inputs[4].previousElementSibling = { tagName: 'DIV', textContent: 'Username *' };
assert.equal(context.window.smartFormFill(data), 5);
assert.deepEqual(inputs.map(input => input.value), ['tester', 'test@example.com', 'test@example.com', 'test@example.com', 'tester']);
console.log('Registration template matching checks passed');

// Story forms commonly use bodytext and place No HTML help before the textarea.
class Textarea extends Input {
  constructor(name) { super(name); this.tagName = 'TEXTAREA'; }
  get value() { return this.stored; }
  set value(value) { this.stored = value; }
}
context.HTMLTextAreaElement = Textarea;
inputs.splice(0, inputs.length, new Textarea('bodytext'), new Textarea('unknown'), new Textarea('comment'), new Input('tags'), new Textarea('captcha'));
inputs[1].previousElementSibling = { tagName: 'P', textContent: 'No HTML', previousElementSibling: { tagName: 'LABEL', textContent: 'Description' } };
data.profile.description = 'A saved story description.';
data.profile.comment = 'A saved comment.';
assert.equal(context.window.smartFormFill(data), 3);
assert.deepEqual(inputs.map(input => input.value), ['A saved story description.', 'A saved story description.', 'A saved comment.', '', '']);
console.log('Story description matching checks passed');

// Every saved popup field has a matching destination, including native dropdowns.
const cases = [
  ['username', 'reg_username', 'tester'], ['email', 'reg_email', 'test@example.com'],
  ['password', 'password', 'secret'], ['confirm-password', 'confirm_password', 'secret'],
  ['url', 'site_url', 'https://example.com'], ['website-title', 'story_title', 'Example story'],
  ['tags', 'keywords', 'health, fitness'], ['category', 'category_id', 'Business'],
  ['location', 'other_location', 'Delhi'], ['description', 'bodytext', 'Story description'],
  ['comment', 'comment', 'My comment'], ['name', 'full_name', 'Test Person'],
  ['given-name', 'firstName', 'Test'], ['family-name', 'lastName', 'Person'],
  ['tel', 'phone_number', '1234567890'], ['organization', 'company_name', 'Example Ltd'],
  ['address-line1', 'address1', 'Street 1'], ['address-line2', 'address2', 'Unit 2'],
  ['address-level2', 'city', 'Delhi'], ['address-level1', 'state', 'Delhi'],
  ['postal-code', 'pin_code', '110001'], ['country-name', 'country', 'India']
];
const profileNames = [...readFileSync('popup.html', 'utf8').matchAll(/<(?:input|textarea) name="([^"]+)"/g)].map(match => match[1]);
assert.deepEqual([...profileNames].sort(), cases.map(([key]) => key).sort());
const allProfile = Object.fromEntries(cases.map(([key, , value]) => [key, value]));
inputs.splice(0, inputs.length, ...cases.map(([key, name]) => key.includes('password') ? new Input(name, 'password') : new Input(name)));
assert.equal(context.window.smartFormFill({ profile: allProfile }), cases.length);
assert.deepEqual(inputs.map(input => input.value), cases.map(([, , value]) => value));
// A previous field's label must not override this control's explicit identity.
inputs.splice(0, inputs.length, new Input('comment'), new Input('captcha_answer'), new Input('otp'), new Input('cc_number'), new Input('agree', 'checkbox'));
inputs[0].previousElementSibling = { tagName: 'LABEL', textContent: 'Story Title' };
assert.equal(context.window.smartFormFill({ profile: allProfile, custom: [['captcha answer', 'do not fill']] }), 1);
assert.deepEqual(inputs.map(input => input.value), ['My comment', '', '', '', '']);
class Select extends Input {
  constructor(name) { super(name); this.tagName = 'SELECT'; this.options = [{ value: '', textContent: 'Choose' }, { value: '3', textContent: 'Business' }]; this.selectedOptions = [this.options[0]]; }
  get value() { return this.stored; }
  set value(value) { this.stored = value; }
}
context.HTMLSelectElement = Select;
inputs.splice(0, inputs.length, new Select('category'));
assert.equal(context.window.smartFormFill({ profile: allProfile }), 1);
assert.equal(inputs[0].value, '3');
inputs[0].selectedOptions = [inputs[0].options[1]];
assert.equal(context.window.smartFormFill({ profile: allProfile }), 0);
console.log('All popup fields, matching priority, protected fields and dropdown checks passed');
