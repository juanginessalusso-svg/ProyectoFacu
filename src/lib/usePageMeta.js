import { useEffect } from 'react';

const SITE_URL = 'https://subastasinsignia.mycloud.uno';

function setAttr(selector, attr, value) {
  const el = document.querySelector(selector);
  if (el) el.setAttribute(attr, value);
}

// Actualiza título, meta description y canonical de la página actual.
export default function usePageMeta(title, description, path) {
  useEffect(() => {
    const url = SITE_URL + path;
    document.title = title;
    setAttr('meta[name="description"]', 'content', description);
    setAttr('link[rel="canonical"]', 'href', url);
    setAttr('meta[property="og:title"]', 'content', title);
    setAttr('meta[property="og:description"]', 'content', description);
    setAttr('meta[property="og:url"]', 'content', url);
  }, [title, description, path]);
}
