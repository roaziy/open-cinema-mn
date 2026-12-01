import { notFound } from 'next/navigation';

/** Any /admin address no page claims gets the 404 inside the admin shell, not the bare one. */
export default function MissingAdminPage(): never {
  notFound();
}
