import { SiteFooter } from "@/components/SiteFooter";
import { SiteNav } from "@/components/SiteNav";
import { getViewerCountry } from "@/lib/viewerCountry";

export default async function SiteLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const viewerCountry = await getViewerCountry();

  return (
    <>
      <SiteNav viewerCountry={viewerCountry} />
      {children}
      <SiteFooter />
    </>
  );
}
