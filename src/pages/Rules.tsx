import { Link } from 'react-router-dom';
import { useContent, useUser, isAdmin, Md } from '../ui/kit';

export default function Rules() {
  const { rules } = useContent();
  const user = useUser();
  return (
    <div className="panel" style={{ maxWidth: 860 }}>
      {isAdmin(user) && <p className="row end"><Link className="btn small" to="/admin?tab=rules">Edit rules</Link></p>}
      <Md text={rules} />
    </div>
  );
}
