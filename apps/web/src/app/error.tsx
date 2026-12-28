'use client';

export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main style={{ padding: '2rem', fontFamily: 'system-ui, sans-serif' }}>
      <h1>Algo deu errado</h1>
      <p>Nao foi possivel abrir esta pagina agora. Tente de novo.</p>
      <button type="button" onClick={() => reset()}>
        Tentar de novo
      </button>
    </main>
  );
}
