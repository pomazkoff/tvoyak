export const PRIVATE_PACK_BUCKET = "private-packs";
export const PRIVATE_PACK_IMAGE_PREFIX = "private-pack://";

export type PrivatePackQuestionInput = {
  prompt: string;
  answer: string;
  variants?: string[];
  value?: number | null;
  image?: string | null;
  imageBase64?: string | null;
  imageMime?: string | null;
};

export type PrivatePackCategoryInput = {
  name: string;
  questions: PrivatePackQuestionInput[];
};

export type PrivatePackInput = {
  title: string;
  slug?: string;
  expiresAt?: string | null;
  categories: PrivatePackCategoryInput[];
};

export type PrivatePackQuestion = {
  category: string;
  prompt: string;
  answer: string;
  variants: string[];
  value: number | null;
  kind: "text" | "image";
  image?: string | null;
  imageBase64?: string | null;
  imageMime?: string | null;
  sortOrder: number;
};

export type ParsedPrivatePack = {
  title: string;
  slug: string;
  expiresAt: string | null;
  questions: PrivatePackQuestion[];
};

export type PrivatePackItemRow = {
  id: string;
  category: string;
  prompt: string;
  answer: string;
  variants: string[] | null;
  value: number | null;
  kind: string | null;
  image_path: string | null;
};
