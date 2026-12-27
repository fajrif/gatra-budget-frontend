import { useQuery } from '@tanstack/react-query';
import { aiApi } from '@/api/ai';

export const IMPORT_MAPPINGS_KEY = ['ai-import-mappings'] as const;

/** Every saved Template Mapping (the `@` list in the chat and the master page). */
export const useImportMappings = () =>
  useQuery({
    queryKey: IMPORT_MAPPINGS_KEY,
    queryFn: () => aiApi.listImportMappings(),
    staleTime: 30_000,
  });
