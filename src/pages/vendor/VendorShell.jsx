import { DashboardLayout } from "@/layouts";
import { EmptyState } from "@/components";
import { faStore } from "@/utils/icons";

/**
 * Wraps every vendor page and short-circuits when the account owns no
 * restaurant, so each page does not repeat the guard.
 */
const VendorShell = ({ restaurant, children }) => {
  if (!restaurant) {
    return (
      <DashboardLayout role="vendor">
        <EmptyState
          icon={faStore}
          title="No restaurant linked to this account"
          description="This vendor account isn't connected to a restaurant yet. An admin needs to link one before you can manage orders or menu items."
        />
      </DashboardLayout>
    );
  }

  return <DashboardLayout role="vendor">{children}</DashboardLayout>;
};

export default VendorShell;
