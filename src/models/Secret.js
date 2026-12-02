import { decrypt } from '../helpers';

export default class Secret {
  constructor() {
    this.id = null;
    this.name = '';
    this.account = '';
    this.password = '';
    // True when the ciphertext could not be decrypted with the current key.
    // Such a secret must never be re-encrypted, or its contents are lost.
    this.decryptFailed = false;
  }

  static async from(data, key) {
    const secret = new Secret();
    secret.id = data.id;
    secret.name = data.name;
    try {
      const { account, password } = JSON.parse(await decrypt(data.ciphertext, key));
      secret.account = account;
      secret.password = password;
    } catch (e) {
      secret.decryptFailed = true;
      console.error(e);
    }
    return secret;
  }
}
