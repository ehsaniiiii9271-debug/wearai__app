import { redirect } from "next/navigation";

export default async function SellerDownloadPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  redirect(
    `https://xxdgdcfiplfgrctllkis.supabase.co/functions/v1/rapid-endpoint?pk=pk_live_${code}`,
  );
}