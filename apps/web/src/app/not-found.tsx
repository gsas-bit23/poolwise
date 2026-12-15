import Link from 'next/link';

export default function NotFound() {
  return <main id="main" className="wrap band"><h1>Nothing at this address</h1><p className="lead"><Link href="/">Go to the home page</Link></p></main>;
}
