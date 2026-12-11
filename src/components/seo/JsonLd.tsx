import React from 'react';
import { jsonForScriptTag } from '@/lib/security';

interface JsonLdProps {
  data: Record<string, any> | Array<Record<string, any>>;
}

export default function JsonLd({ data }: JsonLdProps) {
  if (!data) return null;

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: jsonForScriptTag(data) }}
    />
  );
}

