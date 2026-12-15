# Smart Form Filler — Chrome extension

Save your details, generate content with GPT, and fill website forms in one tab or all open tabs in the current window.

## Install

1. Open `chrome://extensions`.
2. Turn on **Developer mode**.
3. Click **Load unpacked** and select this project folder.
4. Pin the extension to the toolbar.
5. Open the extension and enter your details. Changes are saved automatically.
6. Click **Save & fill this tab** on a website form.

After updating the extension, click **Reload** at `chrome://extensions`.

## Fill all open tabs

Click **Save & fill all open tabs** to apply the same saved details and reviewed GPT draft to all HTTP/HTTPS tabs in the current Chrome window. Allow website access when Chrome requests it. Up to four tabs are processed at a time. Browser pages and inaccessible pages are skipped. Each tab's result appears in the popup, and the latest batch results are saved.

Forms are never submitted automatically. Generate GPT content before filling tabs; the batch does not make additional API requests.

## GPT API setup

Requires Node.js 20+ and PowerShell 7 for the masked key prompt.

1. Create an API key in your OpenAI Platform account. Do not paste it into the extension or chat.
2. Open PowerShell in this project folder and run:

```powershell
$env:OPENAI_API_KEY = Read-Host 'OpenAI API key' -MaskInput
$env:OPENAI_MODEL = Read-Host 'Your available OpenAI model ID'
node server.mjs
```

Choose a text model available to your project that supports the Responses API and Structured Outputs.

3. Copy the **Local backend token** printed in the terminal into the extension. This is separate from your API key and changes whenever the server restarts.
4. Enter a business brief and language, then click **Generate with GPT**. Keep the popup open during generation.
5. Review the generated title, description/post, and comment, then fill the website forms.

Keep the backend terminal open. Press Ctrl+C to stop it. After editing the backend, restart it and update the token in the extension.

Only your brief and requested language are sent to OpenAI. Website pages, saved names/emails, and passwords are not sent. URLs, categories, locations, and personal details use your saved values. Website content is not fetched automatically; include the necessary facts in your brief. Generation uses your OpenAI API quota.

Progress and errors appear directly below the GPT button, including invalid keys, unavailable models, quota limits, and connection failures.

API implementation: [Official OpenAI Structured Outputs documentation](https://developers.openai.com/api/docs/guides/structured-outputs).

## Saved details and field matching

All popup fields, including the brief, language, local backend token, generated text, and replace setting, are saved automatically in Chrome local storage and restored when you reopen the popup. **Delete saved details** clears these values. Update the token after restarting the backend.

Existing form values are preserved by default. Select **Replace existing field values** to overwrite them, including preselected categories. Under **Extra fields**, enter one `Field label = value` per line. The label must match exactly.

Directory and story forms support username, email, website URL, title, tags/keywords, category, description, and comment. Full name can be saved directly or composed from First name and Last name. Story description also matches bodytext and labels separated by No HTML help text. Field identifiers take priority over nearby labels. Classified forms use Website Title for Title, Description for Post, and Email for Your Email. Location has a separate saved field; dropdown text must match the saved value. WMD textarea editors are supported. Email privacy radio selections are preserved.

Saved details stay in browser local storage and are not an encrypted vault. Websites can read values after they are filled, so use trusted websites. Register includes username, email, password, and verify password. Leave Verify password blank to reuse Password. Both fill buttons fill these registration fields; password spaces are preserved. Passwords are stored locally without vault encryption. Complete CAPTCHA manually and click Create user yourself.

Do not save OTPs, payment information, or sensitive identity information under Extra fields.

## Limitations

Standard inputs, textareas, native dropdowns, and open shadow DOM are supported. Chrome internal pages, the Chrome Web Store, embedded iframe forms, custom widgets, closed shadow DOM, and unfamiliar labels may not work. Run fill again after moving to the next step of a dynamic form.

CAPTCHA, OTPs, card details, file uploads, checkboxes, radio buttons, and automatic submission are not supported. Complete these manually.

## Checks

Run field-matching tests with `node content.test.mjs` and backend tests with `node server.test.mjs`. Tests use mocked API responses; live generation requires your API key and an available model.

Serve the test page with `python -m http.server 8080`, then open `http://localhost:8080/test-form.html`. Verify that standard fields populate, existing city is preserved, password and confirmation populate from Register, and CAPTCHA/OTP/consent fields remain unchanged. Enable the replace option to update the city.
