import Link from 'next/link';
import { CHILD_HOME_PATH } from '@/shared/routes';

export default function CriancaNotFound() {
  return (
    <main data-audience="child" className="tf-child-main">
      <h1>Esta pagina nao foi encontrada</h1>
      <p>Vamos voltar para o seu dia?</p>
      <Link href={CHILD_HOME_PATH}>Ir para Meu dia</Link>
    </main>
  );
}
