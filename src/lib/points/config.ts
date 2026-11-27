/**
 * Single configurable scoring & anti-gaming specification for Folio credit points.
 */
export const POINTS_CONFIG = {
  rules: {
    FIRST_VERIFICATION_BONUS: {
      code: "FIRST_VERIFICATION_BONUS",
      label: "Account verified as researcher / professional",
      delta: 50,
      dailyCap: 1,
    },
    PUBLISH_VERIFIED_ARTICLE: {
      code: "PUBLISH_VERIFIED_ARTICLE",
      label: "Published verified long-form article",
      delta: 20,
      dailyCap: 5,
    },
    UPLOAD_VERIFIED_DOCUMENT: {
      code: "UPLOAD_VERIFIED_DOCUMENT",
      label: "Published verified research document",
      delta: 30,
      dailyCap: 5,
    },
    VERIFIED_PEER_ENDORSEMENT: {
      code: "VERIFIED_PEER_ENDORSEMENT",
      label: "Endorsed by a verified peer",
      delta: 10,
      dailyCap: 20,
    },
    CITATION_RECEIVED: {
      code: "CITATION_RECEIVED",
      label: "Cited by another publication",
      delta: 15,
      dailyCap: 15,
    },
  },
  minAccountAgeMinutesForEndorse: 0,
} as const;

export type PointReasonCode = keyof typeof POINTS_CONFIG.rules;
