(() => {
  const normalize = value => String(value || '').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const aliases = {
    'username': ['username', 'user name', 'user', 'login', 'register username', 'reg username', 'reg user', 'register user', 'signup username', 'user login', 'login name', 'user id', 'userid', 'nickname', 'nick name', 'screen name'],
    'url': ['url', 'website', 'website url', 'site url', 'siteurl', 'websiteurl', 'link', 'link url', 'enter website url'],
    'website-title': ['title', 'ad title', 'post title', 'subject', 'website title', 'site title', 'link title', 'enter website title', 'story title', 'news title', 'article title', 'submission title'],
    'tags': ['tags', 'tag', 'keywords', 'keyword', 'story tags', 'post tags', 'meta keywords'],
    'category': ['category', 'category id', 'categoryid', 'cat id', 'catid', 'select category'],
    'description': ['description', 'post', 'post body', 'body', 'content', 'ad description', 'ad text', 'posting body', 'wmd input', 'website description', 'site description', 'link description', 'enter website description', 'bodytext', 'body text', 'story description', 'story content', 'story body', 'news description', 'article description', 'summary', 'story summary', 'article body', 'article content', 'post content', 'details', 'message', 'submit description', 'bodytext 1'],
    'location': ['location', 'location id', 'locationid', 'ad location', 'other location', 'location other', 'specify location', 'city other'],
    'comment': ['comment', 'comments', 'comment text', 'comment content', 'submit a comment', 'your comment', 'leave a comment'],
    'given-name': ['first name', 'firstname', 'given name'],
    'family-name': ['last name', 'lastname', 'surname', 'family name'],
    'name': ['full name', 'fullname', 'your name', 'name'],
    'email': ['email', 'e mail', 'email address', 'your email', 'your email address', 'contact email', 'ad email', 'reg email', 'register email', 'signup email', 'user email', 'email id', 'emailid', 'regemail'],
    'tel': ['phone', 'phone number', 'mobile', 'mobile number', 'telephone', 'contact number', 'contact phone', 'phone no', 'mobile no'],
    'organization': ['company', 'company name', 'organization', 'organisation'],
    'address-line1': ['address', 'street address', 'address line 1', 'address1', 'street'],
    'address-line2': ['address line 2', 'address2', 'apartment', 'suite'],
    'address-level2': ['city', 'town', 'district'],
    'address-level1': ['state', 'province', 'region'],
    'postal-code': ['zip', 'zip code', 'zipcode', 'postal code', 'postcode', 'pin code', 'pincode'],
    'country-name': ['country', 'country name', 'country id', 'country code']
  };
  window.smartFormFill = ({ profile, custom = [], overwrite = false }) => {
    const values = { ...profile, name: profile.name || [profile['given-name'], profile['family-name']].filter(Boolean).join(' ') };
    let count = 0;
    const roots = [document];
    for (let index = 0; index < roots.length; index++) {
      const root = roots[index];
      root.querySelectorAll('*').forEach(element => { if (element.shadowRoot) roots.push(element.shadowRoot); });
      root.querySelectorAll('input, select, textarea').forEach(element => {
        if (element.disabled || element.readOnly || !element.getClientRects().length) return;
        if (element.tagName === 'INPUT' && !['text', 'email', 'tel', 'url', 'search', 'number', 'password'].includes(element.type)) return;
        if (!overwrite && element.tagName !== 'SELECT' && element.value.trim()) return;
        const labels = [...(element.labels || [])].map(label => label.textContent);
        const labelledBy = (element.getAttribute('aria-labelledby') || '').split(/\s+/).map(id => root.getElementById?.(id)?.textContent || '');
        // Older directory templates often use a bold label before the input,
        // without a label/for association.
        let previous = element.previousElementSibling;
        const nearbyLabels = [];
        // Help text such as "No HTML" may sit between the label and textarea.
        // Stay inside this field's siblings and stop at another form control.
        for (let steps = 0; previous && steps < 5; steps++, previous = previous.previousElementSibling) {
          if (/^(INPUT|SELECT|TEXTAREA)$/.test(previous.tagName) || previous.querySelector?.('input, select, textarea')) break;
          if (/^(LABEL|B|STRONG|SPAN|DIV|P|H3|H4)$/.test(previous.tagName)) nearbyLabels.push(previous.textContent);
        }
        const cell = element.closest('td');
        const rowLabel = cell?.previousElementSibling?.textContent || '';
        const hints = [element.name, element.id, element.placeholder, element.getAttribute('aria-label'), ...labels, ...labelledBy, ...nearbyLabels, rowLabel].map(normalize).filter(Boolean);
        // Registration templates use reg_username, register[email], etc.
        const expandHint = hint => [hint, hint.replace(/^(reg|register|registration|signup|sign up|submit|submission|input|field|txt|ctl\d+|main content)\s+/, '').replace(/\s+(field|input|text|required)$/, '')];
        const matchingHints = hints.flatMap(expandHint);
        const autocomplete = (element.autocomplete || '').toLowerCase().split(/\s+/).pop();
        if (/otp|one time|verification|security code|credit|debit|card number|cvv|cvc|captcha|bank|account number|social security|aadhaar|aadhar|passport|pan number/.test(hints.join(' ')) || /^(cc-|one-time-code)/.test(autocomplete)) return;
        let value;
        const passwordField = element.type === 'password' || autocomplete === 'new-password' || autocomplete === 'current-password' || hints.some(hint => /\b(password|passwd|pass word|passwort|pwd|pass1|pass2)\b/.test(hint));
        if (passwordField) {
          const confirmation = hints.some(hint => /confirm|verify|repeat|retype|re type|again|pass2|password2|password 2/.test(hint));
          value = confirmation ? (profile['confirm-password'] || profile.password) : profile.password;
          if (!value) return;
        }
        const customMatch = custom.find(([key]) => hints.includes(normalize(key)));
        if (!passwordField && customMatch) value = customMatch[1];
        if (!value && values[autocomplete]) value = values[autocomplete];
        if (!value && autocomplete === 'country') value = values['country-name'];
        if (!value) {
          // Prefer the control's own identifiers and labels over nearby text.
          for (const hint of matchingHints) {
            const key = Object.keys(aliases).find(key => aliases[key].includes(hint));
            if (key && values[key]) { value = values[key]; break; }
          }
        }
        if (!value && element.type === 'email') value = values.email;
        if (!value) return;
        if (element.tagName === 'SELECT') {
          const selected = element.selectedOptions[0];
          if (!overwrite && element.value.trim() && selected && !/^(choose|select|please choose|please select)/i.test(normalize(selected.textContent))) return;
          const option = [...element.options].find(option => !option.disabled && (normalize(option.value) === normalize(value) || normalize(option.textContent) === normalize(value)));
          if (!option) return;
          value = option.value;
        }
        const prototype = element.tagName === 'SELECT' ? HTMLSelectElement.prototype : element.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
        Object.getOwnPropertyDescriptor(prototype, 'value').set.call(element, value);
        element.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
        element.dispatchEvent(new Event('change', { bubbles: true }));
        count++;
      });
    }
    return count;
  };
})();
