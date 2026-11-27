import {
  isAssistantEffectiveRole,
  useRolePreview,
} from '../hooks/useRolePreview'
import { getActiveTenantId } from '../services/authService'
import { ClinicStaffPanel } from '../components/summary/ClinicStaffPanel'

export function StaffPage() {
  const { sessionRole, effectiveRole } = useRolePreview()
  const TENANT_ID = getActiveTenantId()
  const canManage =
    (sessionRole === 'CLINIC_DOCTOR' || sessionRole === 'SUPER_ADMIN') &&
    !isAssistantEffectiveRole(effectiveRole)

  return (
    <div className="cp-page">
      <div>
        <p className="cp-section-sub">
          Manage assistant accounts, seats, and what assistants can see.
        </p>
      </div>

      <ClinicStaffPanel tenantId={TENANT_ID} canManage={canManage} />
    </div>
  )
}
