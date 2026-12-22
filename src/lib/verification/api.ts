import { getSupabase } from "@/lib/auth/client";

export interface AgeVerificationResult {
  eligible: boolean;
  verified?: boolean;
  age?: number;
  min_age?: number;
}

export async function acceptLegal(version: string): Promise<void> {
  const { error } = await getSupabase().rpc("accept_legal", { p_version: version });
  if (error) throw error;
}

export async function verifyAge(
  birthDate: string,
  countryCode: string,
): Promise<AgeVerificationResult> {
  const { data, error } = await getSupabase().rpc("verify_age", {
    p_birth_date: birthDate,
    p_country: countryCode,
  });
  if (error) throw error;
  return data as AgeVerificationResult;
}
