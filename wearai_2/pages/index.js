import { useEffect } from 'react';

export default function Home() {
  useEffect(() => {
    window.location.href = '/index.html';
  }, []);

  return (
    <div style={{ background: '#0D0D0F', color: '#FFF', minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'sans-serif' }}>
      <p>Loading WearAI...</p>
    </div>
  );
}
