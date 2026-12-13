import Link from 'next/link';

export default function AnnouncementBar() {
  return <div className="flex items-center justify-center gap-5 bg-[#531326] px-4 py-2 text-xs font-medium text-white">
    <Link className="hover:underline" href="/membership">Free delivery for members</Link>
    <span aria-hidden="true" className="text-[#ddb98d]">·</span>
    <Link className="hover:underline" href="/orders">Track your order</Link>
  </div>;
}
