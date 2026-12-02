import React, {
  createContext,
  useContext,
  useEffect,
  useState,
} from 'react';
import {
  startAuthentication,
  startRegistration,
} from '@simplewebauthn/browser';
import { decrypt, deriveKey } from '../helpers';
import {
  fetchSecrets,
  fetchToken,
  fetchWebAuthnLoginOptions,
  fetchWebAuthnRegisterOptions,
  finishWebAuthnLogin,
  finishWebAuthnRegister,
} from '../actions';

const AuthContext = createContext(null);

export default function useAuth() {
  return useContext(AuthContext);
}

export function AuthProvider({ children }) {
  const [key, setKey] = useState(null);
  const [token, setToken] = useState(null);
  const [email, setEmail] = useState(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    // The master password is never persisted: the derived key lives only in
    // memory, so after a reload the user is asked for the master password
    // again. Remove any copy left behind by earlier versions.
    sessionStorage.removeItem('password');
    setToken(sessionStorage.getItem('token'));
    setEmail(sessionStorage.getItem('email'));
    setLoading(false);
  }, []);
  const login = async ({ email, password }) => {
    const { token } = await fetchToken({ email, password });
    const k = await deriveKey(password, email);
    setKey(k);
    setToken(token);
    setEmail(email);
    sessionStorage.setItem('token', token);
    sessionStorage.setItem('email', email);
  };
  const registerPasskey = async () => {
    try {
      const options = await fetchWebAuthnRegisterOptions(token);
      const attestation = await startRegistration({ optionsJSON: options });
      await finishWebAuthnRegister(attestation, token);
    } catch (e) {
      throw new Error(e.response?.data?.message || e.message);
    }
  };
  const loginWithPasskey = async () => {
    try {
      const options = await fetchWebAuthnLoginOptions();
      const assertion = await startAuthentication({ optionsJSON: options });
      const { token, email } = await finishWebAuthnLogin(assertion);
      setToken(token);
      setEmail(email);
      sessionStorage.setItem('token', token);
      sessionStorage.setItem('email', email);
    } catch (e) {
      throw new Error(e.response?.data?.message || e.message);
    }
  };
  const logout = () => {
    setKey(null);
    setToken(null);
    setEmail(null);
    sessionStorage.clear();
  };
  const value = {
    key,
    token,
    email,
    loading,
    login,
    loginWithPasskey,
    registerPasskey,
    logout,
    // Accept the master password only if it can decrypt existing data.
    // Without this check a typo would yield a key that decrypts nothing, and
    // any later save would overwrite real secrets with blanks.
    setKey: async (password) => {
      const k = await deriveKey(password, email);
      const { data } = await fetchSecrets(token);
      if (data.length > 0) {
        const results = await Promise.allSettled(
          data.map((secret) => decrypt(secret.ciphertext, k)),
        );
        if (!results.some((r) => r.status === 'fulfilled')) {
          throw new Error('Incorrect master password');
        }
      }
      setKey(k);
    },
  };
  return (
    <AuthContext.Provider
      value={value}
    >
      {children}
    </AuthContext.Provider>
  );
}
