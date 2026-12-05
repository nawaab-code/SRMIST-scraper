/**
 * Made-up sign-in pages for the tests. They copy the SHAPE the notes record
 * (field names, a decoy input, hidden tokens added on submit, a captcha image
 * loaded by a script) and nothing else: no text, script or value is taken from
 * the real portal. Every value below is invented.
 */
const FAKE_NETID = 'ab1234';
const FAKE_PASSWORD = 'made-up-password-for-tests';
const FAKE_CAPTCHA = 'xK3pQ9';

const random = () => Math.random().toString(16).slice(2, 8);

/**
 * @param {object} [options]
 * @param {string} [options.action] Form action.
 * @param {boolean} [options.decoyCaptcha] Make the page's script show an inline decoy instead of fetching the captcha.
 * @param {string} [options.extraField] Add a visible, named input with this name (for example `otp`).
 * @param {boolean} [options.noCaptcha] Leave out the captcha input and image.
 * @param {string} [options.method]
 * @param {string} [options.error] Text for an error banner.
 * @param {string} [options.alertText] Show a JavaScript alert with this text when the page loads.
 */
function loginPage({
  action = '/srmiststudentportal/LoginServlet', decoyCaptcha = false, extraField = null, noCaptcha = false, method = 'post', error = null, alertText = null,
} = {}) {
  const decoyName = `ph_${random()}`;
  const tokenName = `dtoken_${random()}`;
  return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><title>Fake Student Portal</title></head>
<body>
<!-- <form id="old_form" method="post" action="/old"><input type="text" name="username"><input type="password" name="password"></form> -->
<noscript><p>JavaScript is required.</p></noscript>
${error ? `<div class="error">${error}</div>` : ''}
<form method="${method}" autocomplete="off" id="login_form" action="${action}">
  <input type="text" name="username" id="username" maxlength="6" required>
  <input type="password" name="password" id="password" required>
  <div style="position:absolute;left:-5000px" aria-hidden="true">
    <input type="text" id="${decoyName}" name="${decoyName}" tabindex="-1" autocomplete="off">
  </div>
  ${extraField ? `<input type="text" name="${extraField}">` : ''}
  ${noCaptcha ? '' : '<input type="text" name="captcha" id="captcha" maxlength="8" required>'}
  ${noCaptcha ? '' : '<img id="secure_captcha" data-src="/srmiststudentportal/SCaptchaServlet?token=fake" width="160" height="50" alt="Captcha">'}
  <button type="submit" id="btnLogin">Login</button>
  <input type="hidden" id="challengeId" value="fake-challenge">
  <input type="hidden" name="fpPayload" id="fpPayload">
  <input type="hidden" name="fpToken" id="fpToken">
  <input type="hidden" name="secureToken" value="fake-secure-token">
</form>
<script>
  ${alertText ? `alert(${JSON.stringify(alertText)});` : ''}
  var keys = 0;
  document.addEventListener('keydown', function () { keys += 1; });
  var img = document.getElementById('secure_captcha');
  if (img) {
    if (${decoyCaptcha ? 'true' : 'false'}) {
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="160" height="50"><text x="10" y="30">DECOY</text></svg>');
    } else {
      fetch(img.getAttribute('data-src'), { headers: { 'X-Fake-Proof': 'yes' } })
        .then(function (r) { return r.blob(); })
        .then(function (b) { img.src = URL.createObjectURL(b); });
    }
  }
  document.getElementById('login_form').addEventListener('submit', function () {
    var add = function (name, value) { var i = document.createElement('input'); i.type = 'hidden'; i.name = name; i.value = value; this.appendChild(i); }.bind(this);
    add('${tokenName}', 'fake-domain-token');
    add('telemetry', JSON.stringify({ webdriver: !!navigator.webdriver, keys: keys }));
  });
</script>
</body>
</html>`;
}

/** A page for after a made-up sign-in. It has no sign-in form. */
const signedInPage = '<!DOCTYPE html><html><head><title>Fake Student Home</title></head><body><h1>Fake home</h1><p>Signed in as a made-up student.</p></body></html>';

/** The captcha picture the fake portal serves. */
const captchaSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="50"><rect width="160" height="50" fill="#eee"/><text x="12" y="34" font-size="26" font-family="monospace">${FAKE_CAPTCHA}</text></svg>`;

module.exports = { FAKE_NETID, FAKE_PASSWORD, FAKE_CAPTCHA, loginPage, signedInPage, captchaSvg };
