// "Book your own part" opens My trips' Add a booking sheet as it is; its look
// lives with My trips, so this small module brings the sheet and its styles
// only when the traveller taps the row (StepDone.jsx loads it lazily).
import '../../styles/70-mytrips.css';
import '../../styles/74-mytrips-e.css';

export { AddBookingSheet as default } from '../../auth/mytrips/AddBookingSheet.jsx';
