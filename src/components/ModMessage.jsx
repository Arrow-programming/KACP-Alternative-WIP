import CloseIcon from '@mui/icons-material/Close'
const ModMessage = ({ message, setModMessageOpen }) => {
    return (
        <div className='popup-cover'>
            <div className='popup'>
                <button onClick={() => setModMessageOpen(false)} className='popup-close'><CloseIcon /></button>
                <h1>A moderator left you a message</h1>
                {message.report_id && <p className='popup-subtle'>Report ID: {message?.report_id}</p>}

                <p></p>
                <p>{message.message}</p>
            </div>
        </div>
    );
};

export default ModMessage;