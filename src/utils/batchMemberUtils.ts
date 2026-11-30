import {
  Member,
  MemberCategory,
  MemberDocumentationStatus,
  UserAccount,
} from '../types';
import { isDirectionMember } from '../services/accountSyncService';

export interface BatchMemberActionResult {
  updatedMembers: Member[];
  updatedCount: number;
  skippedCount: number;
  affectedMemberNames: string[];
}

export function applyBatchAssignMembersToUnit(
  members: Member[],
  users: UserAccount[],
  memberIds: string[],
  unitOrTeam: string | undefined,
  nowISO: string
): BatchMemberActionResult {
  const idSet = new Set((memberIds || []).filter(Boolean));
  const cleanTeam = unitOrTeam ? unitOrTeam.trim() : undefined;
  let updatedCount = 0;
  let skippedCount = 0;
  const affectedMemberNames: string[] = [];

  const updatedMembers = members.map((m) => {
    if (!idSet.has(m.id)) return m;
    if (cleanTeam && isDirectionMember(m, users)) {
      skippedCount += 1;
      return m;
    }
    if ((m.unitOrTeam || undefined) === (cleanTeam || undefined)) {
      skippedCount += 1;
      return m;
    }
    updatedCount += 1;
    affectedMemberNames.push(m.fullName);
    return {
      ...m,
      unitOrTeam: cleanTeam || undefined,
      updatedAt: nowISO,
    };
  });

  return { updatedMembers, updatedCount, skippedCount, affectedMemberNames };
}

export function applyBatchUpdateMembersCategory(
  members: Member[],
  memberIds: string[],
  category: MemberCategory,
  nowISO: string
): BatchMemberActionResult {
  const idSet = new Set((memberIds || []).filter(Boolean));
  let updatedCount = 0;
  let skippedCount = 0;
  const affectedMemberNames: string[] = [];

  const updatedMembers = members.map((m) => {
    if (!idSet.has(m.id)) return m;
    if (m.category === category) {
      skippedCount += 1;
      return m;
    }
    updatedCount += 1;
    affectedMemberNames.push(m.fullName);
    return {
      ...m,
      category,
      updatedAt: nowISO,
    };
  });

  return { updatedMembers, updatedCount, skippedCount, affectedMemberNames };
}

export function applyBatchUpdateMembersDocumentationStatus(
  members: Member[],
  memberIds: string[],
  documentationStatus: MemberDocumentationStatus,
  missingDocumentsNote: string | undefined,
  actor: Pick<UserAccount, 'name' | 'role'>,
  nowISO: string
): BatchMemberActionResult {
  const idSet = new Set((memberIds || []).filter(Boolean));
  const cleanNote = (missingDocumentsNote || '').trim();
  let updatedCount = 0;
  let skippedCount = 0;
  const affectedMemberNames: string[] = [];

  const updatedMembers = members.map((m) => {
    if (!idSet.has(m.id)) return m;
    updatedCount += 1;
    affectedMemberNames.push(m.fullName);
    return {
      ...m,
      documentationStatus,
      missingDocumentsNote: documentationStatus === 'falta_documento' ? cleanNote : undefined,
      documentationUpdatedAt: nowISO,
      documentationUpdatedByName: actor.name,
      documentationUpdatedByRole: actor.role,
      updatedAt: nowISO,
    };
  });

  return { updatedMembers, updatedCount, skippedCount, affectedMemberNames };
}

export function applyBatchRenewMembersAnnual(
  members: Member[],
  memberIds: string[],
  year: number,
  nowISO: string
): BatchMemberActionResult {
  const idSet = new Set((memberIds || []).filter(Boolean));
  let updatedCount = 0;
  let skippedCount = 0;
  const affectedMemberNames: string[] = [];

  const updatedMembers = members.map((m) => {
    if (!idSet.has(m.id)) return m;
    if (m.status !== 'ativo' || m.annualRenewalYear >= year) {
      skippedCount += 1;
      return m;
    }
    updatedCount += 1;
    affectedMemberNames.push(m.fullName);
    return {
      ...m,
      annualRenewalYear: year,
      updatedAt: nowISO,
    };
  });

  return { updatedMembers, updatedCount, skippedCount, affectedMemberNames };
}
