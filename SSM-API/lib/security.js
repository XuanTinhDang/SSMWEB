// Encryption of the desktop application (coreBase.dll, class coreBase.Security), needed to read the connections of the
// factories (SSMConnectionsData: ServerName, DatabaseName, Uid, Pwd) and the config.xml of the desktop.
//   EncryptString / DecryptString: DES-CBC, key = 8 first characters of Security.key, IV 12 34 56 78 90 AB CD EF, Base64.
//     Checked against the DLL: EncryptString("abc") = "urMB4pvGfDI=". OpenSSL 3 has no single DES: 3DES with the key three
//     times (K1 = K2 = K3) gives the same result.
//   EncryptMD5: MD5 in upper-case hex (passwords of SystemUsers).
const crypto = require('crypto');

const KEY = Buffer.from('#DANGNHAN#20121982#0907720504#'.slice(0, 8), 'utf8');
const IV = Buffer.from('1234567890ABCDEF', 'hex');
const KEY3 = Buffer.concat([KEY, KEY, KEY]);

function decryptString(text) {
  const value = String(text ?? '').trim();
  if (!value) return '';
  const d = crypto.createDecipheriv('des-ede3-cbc', KEY3, IV);
  return Buffer.concat([d.update(Buffer.from(value, 'base64')), d.final()]).toString('utf8');
}

function encryptString(text) {
  const c = crypto.createCipheriv('des-ede3-cbc', KEY3, IV);
  return Buffer.concat([c.update(String(text ?? ''), 'utf8'), c.final()]).toString('base64');
}

// coreBase.Security.EncryptMD5 = upper hex; the lower hex and Base64 forms are accepted too, as SWS-API.
function md5Variants(password) {
  const hex = crypto.createHash('md5').update(String(password), 'utf8').digest('hex');
  return [hex.toUpperCase(), hex, Buffer.from(hex, 'hex').toString('base64')];
}

const encryptMD5 = (password) => md5Variants(password)[0];

module.exports = { decryptString, encryptString, md5Variants, encryptMD5 };
