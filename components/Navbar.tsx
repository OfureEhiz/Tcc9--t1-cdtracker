import Link from 'next/link';

export default function Navbar() {
  return (
    <nav className="flex justify-between items-center px-6 py-4 bg-gray-900 text-white border-b border-gray-800">
      <div className="text-xl font-bold tracking-wide">
        <Link href="/" className="hover:text-indigo-400 transition-colors">
          Web3 Capstone
        </Link>
      </div>

      <div className="flex items-center space-x-6">
        <Link href="/" className="hover:text-indigo-400 transition-colors">
          Home
        </Link>
        <Link href="/Dashboard" className="hover:text-indigo-400 transition-colors">
          Dashboard
        </Link>

        <button className="bg-indigo-600 hover:bg-indigo-500 text-white px-4 py-2 rounded-lg font-medium transition-colors">
          Connect Wallet
        </button>
      </div>
    </nav>
  );
}
