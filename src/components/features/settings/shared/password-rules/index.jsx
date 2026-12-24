import { getPasswordPolicyApi } from '@/networking/settings/user/password-settings/password-policy-apis';
import { Icon } from '@iconify/react';
import { useEffect, useState } from 'react';
import styles from './styles.module.css';

/** The switched-on rules of Settings > Password Settings. The server checks them again. */
const toRules = (policy) =>
  [
    [true, `At least ${policy.min_length} characters`, (v) => v.length >= policy.min_length],
    [policy.require_uppercase, 'A capital letter', (v) => /[A-Z]/.test(v)],
    [policy.require_lowercase, 'A small letter', (v) => /[a-z]/.test(v)],
    [policy.require_numbers, 'A number', (v) => /[0-9]/.test(v)],
    [policy.require_special_chars, 'A special character, such as ! @ # $ %', (v) => /[^A-Za-z0-9\s]/.test(v)],
  ]
    .filter(([isOn]) => isOn)
    .map(([, text, isMet]) => ({ text, isMet }));

/** The rules for a new password; read again each time `isActive` becomes true */
export const usePasswordRules = (isActive = true) => {
  const [rules, setRules] = useState([]);

  useEffect(() => {
    if (!isActive) return;
    getPasswordPolicyApi()
      .then(({ data }) => setRules(toRules(data)))
      .catch((error) => console.error('The password rules could not be loaded:', error));
  }, [isActive]);

  return rules;
};

/** The error of a new password, or null */
export const passwordError = (rules, password) =>
  rules.every((rule) => rule.isMet(password)) ? null : 'The password does not meet all the rules';

/** The list of rules; the ones the password meets already are ticked */
export const PasswordRules = ({ rules, password }) =>
  rules.length > 0 && (
    <ul className={styles.rules}>
      {rules.map(({ text, isMet }) => {
        const met = isMet(password || '');
        return (
          <li key={text} className={met ? styles.met : undefined}>
            <Icon icon={met ? 'mdi:check' : 'mdi:circle-small'} width={16} height={16} aria-hidden />
            {text}
          </li>
        );
      })}
    </ul>
  );
