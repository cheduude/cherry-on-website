// src/components/Cabinet/pages/Subscription.tsx
import React, { useEffect, useState } from 'react';
import styles from './Subscription.module.css';
import { Copy, CheckCircle, Monitor, Apple, Smartphone, Server } from 'lucide-react';
import { useAuth } from '../../../hooks/useAuth';
import { fetchVpnUser, remnaEmailForSession } from '../../../lib/vpnCabinetAccess';

const Subscription: React.FC = () => {
  const { isAuthenticated } = useAuth();
  const [copied, setCopied] = useState(false);
  const [configLink, setConfigLink] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const platforms = [
    { name: 'Windows', icon: Monitor, link: 'https://example.com/windows' },
    { name: 'macOS', icon: Apple, link: 'https://example.com/macos' },
    { name: 'Android', icon: Smartphone, link: 'https://example.com/android' },
    { name: 'iOS', icon: Apple, link: 'https://example.com/ios' },
    { name: 'Linux', icon: Server, link: 'https://example.com/linux' },
  ];

  useEffect(() => {
    if (!isAuthenticated) {
      setLoading(false);
      setError('Не удалось определить аккаунт для подписки');
      return;
    }

    let cancelled = false;
    setCopied(false);
    setConfigLink(null);
    setError(null);
    setLoading(true);

    void (async () => {
      try {
        const email = await remnaEmailForSession();
        if (cancelled) return;
        if (!email) {
          setError('Не удалось определить аккаунт для подписки');
          return;
        }
        const vpnUser = await fetchVpnUser(email);
        if (cancelled) return;
        const url = vpnUser?.sub_url?.trim() || '';
        setConfigLink(url || null);
        if (!url) setError('Ссылка подписки пока недоступна');
      } catch {
        if (!cancelled) setError('Не удалось получить подписку');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isAuthenticated]);

  const copyConfigLink = () => {
    if (!configLink) return;
    void navigator.clipboard.writeText(configLink);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className={styles.subscription}>
      <h1 className={styles.title}>Подключение VPN</h1>

      <div className={styles.section}>
        <h2>Инструкция</h2>
        <ol className={styles.instructions}>
          <li>Скачайте приложение для вашей платформы</li>
          <li>Импортируйте конфигурацию по ссылке ниже</li>
          <li>Подключитесь и пользуйтесь</li>
        </ol>
      </div>

      <div className={styles.section}>
        <h2>Конфигурация</h2>
        <div className={styles.configLink}>
          {loading ? (
            <p className={styles.configStatus}>Загрузка подписки...</p>
          ) : configLink ? (
            <>
              <a className={styles.configUrl} href={configLink} target="_blank" rel="noopener noreferrer">
                {configLink}
              </a>
              <button
                className={`${styles.copyButton} ${copied ? styles.copied : ''}`}
                onClick={copyConfigLink}
                aria-label={copied ? 'Ссылка скопирована' : 'Скопировать ссылку'}
              >
                {copied ? <CheckCircle size={20} strokeWidth={1.5} /> : <Copy size={20} strokeWidth={1.5} />}
              </button>
            </>
          ) : (
            <p className={styles.configStatus}>{error}</p>
          )}
        </div>
      </div>

      <div className={styles.section}>
        <h2>Приложения по платформам</h2>
        <div className={styles.platformGrid}>
          {platforms.map(p => {
            const Icon = p.icon;
            return (
              <a key={p.name} href={p.link} className={styles.platformCard} target="_blank" rel="noopener noreferrer">
                <Icon size={18} strokeWidth={1.5} />
                <span>{p.name}</span>
              </a>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default Subscription;